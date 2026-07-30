package com.workflow.engine.controller;

import com.workflow.engine.dto.StartProcessInstanceRequest;
import com.workflow.engine.exception.ResourceNotFoundException;
import com.workflow.engine.model.ExecutionHistory;
import com.workflow.engine.model.ProcessDefinition;
import com.workflow.engine.model.ProcessInstance;
import com.workflow.engine.repository.ExecutionHistoryRepository;
import com.workflow.engine.repository.ProcessDefinitionRepository;
import com.workflow.engine.repository.ProcessInstanceRepository;
import com.workflow.engine.service.WorkflowEngineService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@Slf4j
@RestController
@RequestMapping("/instances")
public class InstanceController {

    @Autowired
    private ProcessInstanceRepository instanceRepository;

    @Autowired
    private ProcessDefinitionRepository definitionRepository;

    @Autowired
    private WorkflowEngineService workflowEngineService;

    @Autowired
    private ExecutionHistoryRepository historyRepository;

    @PostMapping("/{key}/start")
    @ResponseStatus(HttpStatus.CREATED)
    public ProcessInstance startProcessInstance(
            @PathVariable String key,
            @RequestBody StartProcessInstanceRequest request) {

        log.info("[PROCESS START INITIATED] Süreç başlatma isteği -> Key: {}, Başlatan: {}",
                key, request.getStartedBy());

        ProcessDefinition def = definitionRepository.findByProcessKeyAndIsActiveTrue(key)
                .orElseThrow(() -> {
                    log.error("[PROCESS START ERROR] Aktif süreç tanımı bulunamadı -> Key: {}", key);
                    return new ResourceNotFoundException("Aktif süreç tanımı bulunamadı: " + key);
                });

        String startedBy = request.getStartedBy() != null ? request.getStartedBy() : "bilinmeyen_kullanici";

        ProcessInstance instance = new ProcessInstance();
        instance.setDefinition(def);
        instance.setStatus("ACTIVE");
        instance.setVariables(request.getVariables());
        instance.setStartedBy(startedBy);
        instance.setCurrentNodeId(def.getStartNode());

        ProcessInstance savedInstance = instanceRepository.save(instance);
        log.info("[PROCESS INSTANCE CREATED] Süreç örneği oluşturuldu -> Instance ID: {}, StartNode: {}",
                savedInstance.getId(), def.getStartNode());

        workflowEngineService.moveNext(savedInstance.getId());

        return instanceRepository.findById(savedInstance.getId()).orElse(savedInstance);
    }

    @GetMapping
    public List<ProcessInstance> getAllDefinitions() {
        return instanceRepository.findAll();
    }

    @GetMapping("/{id}")
    public ProcessInstance getInstanceById(@PathVariable UUID id) {
        return instanceRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Süreç örneği bulunamadı: " + id));
    }

    @GetMapping("/{id}/variables")
    public Map<String, Object> getInstanceVariables(@PathVariable UUID id) {
        ProcessInstance instance = instanceRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Süreç örneği bulunamadı: " + id));
        return instance.getVariables();
    }

    @GetMapping("/{id}/history")
    public List<ExecutionHistory> getInstanceHistory(@PathVariable UUID id) {
        if (!instanceRepository.existsById(id)) {
            throw new ResourceNotFoundException("Süreç örneği bulunamadı: " + id);
        }
        return historyRepository.findByProcessInstanceIdOrderByExitedAtAsc(id);
    }

    @PutMapping("/{id}/suspend")
    public ProcessInstance suspendInstance(@PathVariable UUID id) {
        log.warn("[PROCESS SUSPEND] Süreç donduruluyor (Suspend) -> Instance ID: {}", id);
        return workflowEngineService.suspendInstance(id);
    }

    @PutMapping("/{id}/resume")
    public ProcessInstance resumeInstance(@PathVariable UUID id) {
        log.info("[PROCESS RESUME] Dondurulmuş süreç tekrar başlatılıyor (Resume) -> Instance ID: {}", id);
        return workflowEngineService.resumeInstance(id);
    }

    @DeleteMapping("/{id}")
    public ProcessInstance terminateInstance(
            @PathVariable UUID id,
            @RequestParam(required = false, defaultValue = "Kullanıcı tarafından sonlandırıldı") String reason) {
        log.warn("[PROCESS TERMINATE] Süreç zorla sonlandırılıyor -> Instance ID: {}, Sebep: {}", id, reason);
        return workflowEngineService.terminateInstance(id, reason);
    }
}