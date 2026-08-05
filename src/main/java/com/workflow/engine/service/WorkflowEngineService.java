package com.workflow.engine.service;

import com.workflow.engine.exception.InvalidTaskStateException;
import com.workflow.engine.exception.ResourceNotFoundException;
import com.workflow.engine.exception.TaskConcurrencyConflictException;
import com.workflow.engine.model.ExecutionHistory;
import com.workflow.engine.model.ProcessInstance;
import com.workflow.engine.model.Task;
import com.workflow.engine.repository.ExecutionHistoryRepository;
import com.workflow.engine.repository.ProcessInstanceRepository;
import com.workflow.engine.repository.TaskRepository;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.expression.MapAccessor;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.expression.ExpressionParser;
import org.springframework.expression.spel.standard.SpelExpressionParser;
import org.springframework.expression.spel.support.StandardEvaluationContext;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestTemplate;

import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Slf4j
@Service
public class WorkflowEngineService {

    @Autowired
    private ProcessInstanceRepository instanceRepository;

    @Autowired
    private TaskRepository taskRepository;

    @Autowired
    private ExecutionHistoryRepository historyRepository;

    @Autowired
    private RestTemplate restTemplate;

    private final ExpressionParser parser = new SpelExpressionParser();

    @Transactional
    public void moveNext(UUID instanceId) {
        log.info("[MOVE NEXT] Süreç ilerletiliyor. Instance ID: {}", instanceId);

        ProcessInstance instance = instanceRepository.findById(instanceId)
                .orElseThrow(() -> new ResourceNotFoundException("Süreç örneği bulunamadı: " + instanceId));

        if (!"ACTIVE".equals(instance.getStatus())) {
            log.warn("[MOVE NEXT] Süreç ACTIVE durumda değil, durduruldu. Status: {}, Instance ID: {}", instance.getStatus(), instanceId);
            return;
        }

        String currentNodeId = instance.getCurrentNodeId();
        Map<String, Object> nodes = instance.getDefinition().getNodes();

        @SuppressWarnings("unchecked")
        Map<String, Object> currentNode = (Map<String, Object>) nodes.get(currentNodeId);

        if (currentNode == null) {
            log.error("[MOVE NEXT] Tanımda Düğüm Bulunamadı! Node ID: {}, Instance ID: {}", currentNodeId, instanceId);
            throw new ResourceNotFoundException("Tüm tanımda düğüm bulunamadı: " + currentNodeId);
        }

        String nodeType = (String) currentNode.get("type");
        log.info("[MOVE NEXT] İşlenen Düğüm: ID = {}, Type = {}", currentNodeId, nodeType);

        logExecutionEntry(instance, currentNodeId, nodeType);

        switch (nodeType) {
            case "START":
                String nextNode = (String) currentNode.get("nextNode");
                closeExecutionLog(instanceId, currentNodeId, "STARTED");

                instance.setCurrentNodeId(nextNode);
                instanceRepository.save(instance);

                moveNext(instanceId);
                break;

            case "USER_TASK":
                boolean hasActiveTask = taskRepository.existsByProcessInstanceIdAndNodeIdAndEndedAtIsNull(instanceId, currentNodeId);

                if (!hasActiveTask) {
                    Task task = new Task();
                    task.setProcessInstance(instance);
                    task.setNodeId(currentNodeId);
                    String readableName = currentNode.containsKey("name") ?
                            (String) currentNode.get("name") : currentNodeId;
                    task.setTaskName(readableName);
                    task.setTaskSubject(instance.getDefinition().getProcessName());
                    task.setTaskType(nodeType);
                    task.setAssigneeRole(resolveAssigneeRole(currentNode, instance.getVariables()));

                    taskRepository.save(task);
                    log.info("[USER TASK CREATED] Görev oluşturuldu. Task ID: {}, Role: {}", task.getId(), task.getAssigneeRole());
                } else {
                    log.debug("[USER TASK] Zaten aktif görev var. Node ID: {}", currentNodeId);
                }
                break;

            case "EXCLUSIVE_GATEWAY":
                @SuppressWarnings("unchecked")
                List<Map<String, Object>> transitions = (List<Map<String, Object>>) currentNode.get("transitions");
                String selectedNextNode = evaluateGatewayTransitions(transitions, instance.getVariables());

                closeExecutionLog(instanceId, currentNodeId, "GATEWAY_ROUTED: " + selectedNextNode);

                instance.setCurrentNodeId(selectedNextNode);
                instanceRepository.save(instance);

                moveNext(instanceId);
                break;

            case "SERVICE_TASK":
                String action = (String) currentNode.get("action");
                String serviceMessage = (String) currentNode.get("message");
                String webhookUrl = (String) currentNode.get("webhookUrl");

                executeServiceTask(action, serviceMessage, webhookUrl, instance.getVariables());

                String serviceNextNode = (String) currentNode.get("nextNode");

                closeExecutionLog(instanceId, currentNodeId, "SERVICE_EXECUTED");

                instance.setCurrentNodeId(serviceNextNode);
                instanceRepository.save(instance);

                moveNext(instanceId);
                break;

            case "END":
                closeExecutionLog(instanceId, currentNodeId, "COMPLETED");
                instance.setStatus("COMPLETED");
                instanceRepository.save(instance);
                log.info("[PROCESS COMPLETED] Süreç başarıyla tamamlandı. Instance ID: {}", instanceId);
                break;
        }
    }

    @Transactional
    public void completeTask(UUID taskId, Map<String, Object> incomingVariables, String completedBy) {
        log.info("[COMPLETE TASK] Görev tamamlanıyor. Task ID: {}, Kullanıcı: {}", taskId, completedBy);

        Task task = taskRepository.findById(taskId)
                .orElseThrow(() -> new ResourceNotFoundException("Görev bulunamadı: " + taskId));

        if (task.getAssigneeUser() != null && !task.getAssigneeUser().equals(completedBy)) {
            log.warn("[COMPLETE TASK FAILED] Görev atanmış kullanıcı dışında biri tarafından tamamlanmaya çalışıldı. Atanan: {}, Çalışan: {}", task.getAssigneeUser(), completedBy);
            throw new InvalidTaskStateException(
                    "Bu görev " + task.getAssigneeUser() + " kişisine atanmış. " +
                            completedBy + " olarak bu görevi tamamlayamazsınız. Önce görevi devralmalısınız."
            );
        }

        if (task.getEndedAt() != null) {
            log.warn("[COMPLETE TASK FAILED] Zaten tamamlanmış görev. Task ID: {}", taskId);
            throw new InvalidTaskStateException("Bu görev zaten tamamlanmış veya iptal edilmiş!");
        }

        if (task.isSuspended()) {
            log.warn("[COMPLETE TASK FAILED] Askıdaki görev tamamlanamaz. Task ID: {}", taskId);
            throw new InvalidTaskStateException(
                    "Bu görev askıya alınmış durumda. Süreç PUT /instances/{id}/resume ile devam ettirilmeden görev tamamlanamaz.");
        }

        ProcessInstance instance = task.getProcessInstance();
        if (instance == null) {
            instance = instanceRepository.findById(task.getInstanceId())
                    .orElseThrow(() -> new ResourceNotFoundException("Süreç örneği bulunamadı!"));
        }

        if (!"ACTIVE".equals(instance.getStatus())) {
            log.warn("[COMPLETE TASK FAILED] Süreç pasif durumda. Instance ID: {}, Status: {}", instance.getId(), instance.getStatus());
            throw new InvalidTaskStateException(
                    "Süreç ACTIVE durumda değil (mevcut durum: " + instance.getStatus() + "), görev tamamlanamaz.");
        }

        task.setEndedAt(LocalDateTime.now());
        task.setCompletedBy(completedBy);

        try {
            taskRepository.saveAndFlush(task);
        } catch (OptimisticLockingFailureException ex) {
            log.error("[OPTIMISTIC LOCKING ERROR] Eşzamanlı görev tamamlama çakışması! Task ID: {}", taskId);
            throw new TaskConcurrencyConflictException(
                    "Bu görev siz işlemi tamamlarken başka bir kullanıcı tarafından eşzamanlı olarak tamamlanmış. " +
                            "Lütfen görev listenizi yenileyip tekrar deneyin."
            );
        }

        if (incomingVariables != null) {
            if (instance.getVariables() == null) {
                instance.setVariables(new HashMap<>(incomingVariables));
            } else {
                instance.getVariables().putAll(incomingVariables);
            }
        }

        boolean isApproved = incomingVariables != null &&
                Boolean.TRUE.equals(incomingVariables.get("approved"));

        String resultStatus = (isApproved ? "APPROVED_BY_" : "REJECTED_BY_") + completedBy;
        closeExecutionLog(instance.getId(), task.getNodeId(), resultStatus);

        Map<String, Object> nodes = instance.getDefinition().getNodes();
        @SuppressWarnings("unchecked")
        Map<String, Object> currentNode = (Map<String, Object>) nodes.get(task.getNodeId());

        String nextNodeId = null;

        if (currentNode.containsKey("transitions")) {
            @SuppressWarnings("unchecked")
            List<Map<String, Object>> transitions = (List<Map<String, Object>>) currentNode.get("transitions");
            nextNodeId = evaluateGatewayTransitions(transitions, instance.getVariables());
        } else if (currentNode.containsKey("nextNode")) {
            nextNodeId = (String) currentNode.get("nextNode");
        }

        if (nextNodeId == null) {
            throw new ResourceNotFoundException("USER_TASK sonrasında geçerli bir düğüm bulunamadı: " + task.getNodeId());
        }

        instance.setCurrentNodeId(nextNodeId);
        instanceRepository.save(instance);

        moveNext(instance.getId());
    }

    @Transactional
    public ProcessInstance suspendInstance(UUID instanceId) {
        log.info("[SUSPEND INSTANCE] Süreç askıya alınıyor. Instance ID: {}", instanceId);
        ProcessInstance instance = instanceRepository.findById(instanceId)
                .orElseThrow(() -> new ResourceNotFoundException("Süreç örneği bulunamadı: " + instanceId));

        if (!"ACTIVE".equals(instance.getStatus())) {
            throw new InvalidTaskStateException(
                    "Yalnızca ACTIVE durumundaki bir süreç askıya alınabilir. Güncel durum: " + instance.getStatus());
        }

        instance.setStatus("SUSPENDED");
        instanceRepository.save(instance);

        List<Task> openTasks = taskRepository.findByProcessInstanceIdAndEndedAtIsNull(instanceId);
        openTasks.forEach(t -> t.setSuspended(true));
        taskRepository.saveAll(openTasks);

        logSystemEvent(instanceId, instance.getCurrentNodeId(), "SYSTEM_EVENT", "SUSPENDED");

        return instance;
    }

    @Transactional
    public ProcessInstance resumeInstance(UUID instanceId) {
        log.info("[RESUME INSTANCE] Süreç devam ettiriliyor. Instance ID: {}", instanceId);
        ProcessInstance instance = instanceRepository.findById(instanceId)
                .orElseThrow(() -> new ResourceNotFoundException("Süreç örneği bulunamadı: " + instanceId));

        if (!"SUSPENDED".equals(instance.getStatus())) {
            throw new InvalidTaskStateException(
                    "Yalnızca SUSPENDED durumundaki bir süreç devam ettirilebilir. Güncel durum: " + instance.getStatus());
        }

        instance.setStatus("ACTIVE");
        instanceRepository.save(instance);

        List<Task> suspendedTasks = taskRepository.findByProcessInstanceIdAndEndedAtIsNull(instanceId);
        suspendedTasks.forEach(t -> t.setSuspended(false));
        taskRepository.saveAll(suspendedTasks);

        logSystemEvent(instanceId, instance.getCurrentNodeId(), "SYSTEM_EVENT", "RESUMED");

        return instance;
    }

    private void logSystemEvent(UUID instanceId, String currentNodeId, String nodeType, String eventResult) {
        ProcessInstance instance = instanceRepository.findById(instanceId)
                .orElseThrow(() -> new ResourceNotFoundException("Süreç örneği bulunamadı: " + instanceId));

        LocalDateTime now = LocalDateTime.now();
        ExecutionHistory history = new ExecutionHistory();
        history.setProcessInstance(instance);
        history.setNodeId(currentNodeId != null ? currentNodeId : "SYSTEM");
        history.setNodeType(nodeType);
        history.setEnteredAt(now);
        history.setExitedAt(now);
        history.setTransitionResult(eventResult);

        historyRepository.save(history);
    }

    @Transactional
    public ProcessInstance terminateInstance(UUID instanceId, String reason) {
        log.info("[TERMINATE INSTANCE] Süreç sonlandırılıyor. Instance ID: {}, Sebep: {}", instanceId, reason);
        ProcessInstance instance = instanceRepository.findById(instanceId)
                .orElseThrow(() -> new ResourceNotFoundException("Süreç örneği bulunamadı: " + instanceId));

        if ("COMPLETED".equals(instance.getStatus()) || "TERMINATED".equals(instance.getStatus())) {
            throw new InvalidTaskStateException(
                    "Süreç zaten " + instance.getStatus() + " durumunda, tekrar sonlandırılamaz.");
        }

        LocalDateTime now = LocalDateTime.now();

        List<Task> openTasks = taskRepository.findByProcessInstanceIdAndEndedAtIsNull(instanceId);
        openTasks.forEach(t -> {
            t.setEndedAt(now);
            t.setSuspended(false);
        });
        taskRepository.saveAll(openTasks);

        List<ExecutionHistory> openHistoryEntries = historyRepository.findByProcessInstanceIdAndExitedAtIsNull(instanceId);
        openHistoryEntries.forEach(h -> {
            h.setExitedAt(now);
            h.setTransitionResult("TERMINATED: " + reason);
        });
        historyRepository.saveAll(openHistoryEntries);

        instance.setStatus("TERMINATED");
        instance.setTerminationReason(reason);
        instanceRepository.save(instance);

        return instance;
    }

    private String resolveAssigneeRole(Map<String, Object> node, Map<String, Object> variables) {
        if (node.containsKey("assigneeRoleTemplate")) {
            String template = (String) node.get("assigneeRoleTemplate");
            if (variables != null) {
                for (Map.Entry<String, Object> entry : variables.entrySet()) {
                    template = template.replace("{" + entry.getKey() + "}", String.valueOf(entry.getValue()));
                }
            }
            return template;
        }
        return (String) node.get("defaultAssigneeRole");
    }

    private String evaluateGatewayTransitions(List<Map<String, Object>> transitions, Map<String, Object> variables) {
        StandardEvaluationContext context = new StandardEvaluationContext();
        context.addPropertyAccessor(new MapAccessor());
        context.setVariable("variables", variables);

        for (Map<String, Object> transition : transitions) {
            String condition = (String) transition.get("condition");
            String nextNode = (String) transition.get("nextNode");

            try {
                String formattedCondition = condition.replace("variables.", "#variables.");
                Boolean result = parser.parseExpression(formattedCondition).getValue(context, Boolean.class);

                if (Boolean.TRUE.equals(result)) {
                    if (condition.contains("approved == true") || condition.contains("approved == 'true'")) {
                        log.info("[GATEWAY DECISION - APPROVED] Koşul sağlandı ({}) -> Süreç ONAY yönünde ilerliyor. Sonraki Düğüm: {}", condition, nextNode);
                    } else if (condition.contains("approved == false") || condition.contains("approved == 'false'")) {
                        log.warn("[GATEWAY DECISION - REJECTED] Koşul sağlandı ({}) -> Süreç RED yönünde ilerliyor. Sonraki Düğüm: {}", condition, nextNode);
                    } else {
                        log.info("[GATEWAY DECISION - EVALUATED] Koşul sağlandı ({}) -> Hedef Düğüm: {}", condition, nextNode);
                    }

                    return nextNode;
                } else {
                    log.debug("[GATEWAY EVALUATION] Koşul sağlanmadı: {}", condition);
                }
            } catch (Exception e) {
                log.error("[GATEWAY EVALUATION ERROR] Koşul değerlendirilemedi: {} -> Hata: {}", condition, e.getMessage());
            }
        }

        log.error("[GATEWAY ERROR] Hiçbir koşul sağlanmadı! Mevcut Değişkenler: {}", variables);
        throw new ResourceNotFoundException("Gateway üzerindeki hiçbir koşul sağlanmadı!");
    }

    private void executeServiceTask(String action, String message, String webhookUrl, Map<String, Object> variables) {
        if (action == null) {
            log.warn("[SERVICE TASK] Aksiyon tipi belirtilmemiş! Mesaj: {}", message);
            return;
        }

        switch (action) {
            case "WEBHOOK_CALLBACK":
                sendWebhookNotification(webhookUrl, message, variables);
                break;

            case "LOG_SIMULATION":
                log.info("[SERVICE TASK - LOG SIMULATION] {}", message);
                break;

            default:
                log.warn("[SERVICE TASK - UNKNOWN ACTION] Aksiyon: {}, Mesaj: {}", action, message);
        }
    }

    private void sendWebhookNotification(String webhookUrl, String message, Map<String, Object> variables) {
        if (webhookUrl == null || webhookUrl.isBlank()) {
            log.warn("[WEBHOOK SKIPPED] Webhook URL tanımlanmadığı için istek atılmadı. Mesaj: {}", message);
            return;
        }

        try {
            log.info("[WEBHOOK SENDING] İstek gönderiliyor... URL: {}", webhookUrl);

            HttpHeaders headers = new HttpHeaders();
            headers.setContentType(MediaType.APPLICATION_JSON);

            Map<String, Object> payload = new HashMap<>();
            payload.put("message", message);
            payload.put("timestamp", LocalDateTime.now().toString());
            payload.put("variables", variables);

            HttpEntity<Map<String, Object>> requestEntity = new HttpEntity<>(payload, headers);

            restTemplate.postForEntity(webhookUrl, requestEntity, String.class);
            log.info("[WEBHOOK SUCCESS] Webhook başarıyla gönderildi -> URL: {}", webhookUrl);

        } catch (Exception e) {
            log.error("[WEBHOOK ERROR] Webhook çağrısı başarısız oldu! URL: {}, Hata: {}", webhookUrl, e.getMessage());
        }
    }

    private void logExecutionEntry(ProcessInstance instance, String nodeId, String nodeType) {
        boolean exists = historyRepository.findFirstByProcessInstanceIdAndNodeIdAndExitedAtIsNull(instance.getId(), nodeId).isPresent();
        if (!exists) {
            ExecutionHistory history = new ExecutionHistory();
            history.setProcessInstance(instance);
            history.setNodeId(nodeId);
            history.setNodeType(nodeType);
            history.setEnteredAt(LocalDateTime.now());
            historyRepository.save(history);
        }
    }

    private void closeExecutionLog(UUID instanceId, String nodeId, String result) {
        historyRepository.findFirstByProcessInstanceIdAndNodeIdAndExitedAtIsNull(instanceId, nodeId)
                .ifPresent(h -> {
                    h.setExitedAt(LocalDateTime.now());
                    h.setTransitionResult(result);
                    historyRepository.save(h);
                });
    }

    @Transactional
    public Task claimTask(UUID taskId, String userId) {
        log.info("[CLAIM TASK] Görev devralınıyor. Task ID: {}, Kullanıcı: {}", taskId, userId);
        Task task = taskRepository.findById(taskId)
                .orElseThrow(() -> new ResourceNotFoundException("Görev bulunamadı: " + taskId));

        if (task.getEndedAt() != null) {
            throw new InvalidTaskStateException("Kapanmış veya iptal edilmiş görev üstüne alınamaz.");
        }

        if (task.isSuspended()) {
            throw new InvalidTaskStateException("Askıdaki görev üstüne alınamaz.");
        }

        if (userId.equals(task.getAssigneeUser())) {
            throw new InvalidTaskStateException("Bu görevi zaten daha önce üstünüze aldınız!");
        }

        if (task.getAssigneeUser() != null) {
            throw new InvalidTaskStateException("Bu görev zaten başka bir kullanıcı (" + task.getAssigneeUser() + ") tarafından üstlenilmiş!");
        }

        task.setAssigneeUser(userId);
        Task savedTask = taskRepository.save(task);

        logSystemEvent(savedTask.getProcessInstance().getId(), savedTask.getNodeId(), "USER_TASK", "CLAIMED_BY_" + userId);

        return savedTask;
    }

    @Transactional
    public Task unclaimTask(UUID taskId, String userId) {
        log.info("[UNCLAIM TASK] Görev bırakılıyor. Task ID: {}, Kullanıcı: {}", taskId, userId);
        Task task = taskRepository.findById(taskId)
                .orElseThrow(() -> new ResourceNotFoundException("Görev bulunamadı: " + taskId));

        if (task.getAssigneeUser() == null) {
            throw new InvalidTaskStateException("Bu görev zaten sahiplenilmemiş (ortak havuzda).");
        }

        if (!task.getAssigneeUser().equals(userId)) {
            throw new InvalidTaskStateException("Başka bir kullanıcının üzerindeki görevi bırakamazsınız.");
        }

        task.setAssigneeUser(null);
        Task savedTask = taskRepository.save(task);

        logSystemEvent(savedTask.getProcessInstance().getId(), savedTask.getNodeId(), "USER_TASK", "UNCLAIMED_BY_" + userId);

        return savedTask;
    }
}