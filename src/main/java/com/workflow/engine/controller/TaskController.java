package com.workflow.engine.controller;

import com.workflow.engine.dto.CompleteTaskRequest;
import com.workflow.engine.model.Task;
import com.workflow.engine.repository.TaskRepository;
import com.workflow.engine.service.WorkflowEngineService;
import jakarta.validation.Valid;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@Slf4j
@RestController
@RequestMapping("/tasks")
public class TaskController {

    @Autowired
    private WorkflowEngineService workflowEngineService;

    @Autowired
    private TaskRepository taskRepository;

    @GetMapping
    public List<Task> getPendingTasks(
            @RequestParam String assignee,
            @RequestParam(value = "X-User-Id", required = false) String userId) {

        log.info("[TASK FETCH] Görev listesi sorgulanıyor -> Assignee Role: {}, User ID: {}", assignee, userId);

        if (userId != null && !userId.isBlank()) {
            return taskRepository.findClaimedTasksByRoleAndUserId(assignee, userId);
        }

        return taskRepository.findUnclaimedTasksByRole(assignee);
    }

    @PostMapping("/{id}/complete")
    public ResponseEntity<Void> completeHumanTask(
            @PathVariable UUID id,
            @Valid @RequestBody CompleteTaskRequest request) {

        log.info("[TASK COMPLETE INITIATED] Task tamamlanıyor -> Task ID: {}, Yapan: {}, Karar Değişkenleri: {}",
                id, request.getCompletedBy(), request.getVariables());

        workflowEngineService.completeTask(id, request.getVariables(), request.getCompletedBy());

        log.info("[TASK COMPLETE SUCCESS] Task başarıyla tamamlandı -> Task ID: {}", id);
        return ResponseEntity.ok().build();
    }

    @PostMapping("/{id}/claim")
    public ResponseEntity<Task> claimTask(
            @PathVariable UUID id,
            @RequestHeader("X-User-Id") String userId) {

        log.info("[TASK CLAIM INITIATED] Task üstleniliyor -> Task ID: {}, Üstlenen Kullanıcı: {}", id, userId);
        Task task = workflowEngineService.claimTask(id, userId);
        log.info("[TASK CLAIM SUCCESS] Task başarıyla üstlenildi -> Task ID: {}, Assignee: {}", id, task.getAssigneeUser());

        return ResponseEntity.ok(task);
    }

    @PostMapping("/{id}/unclaim")
    public ResponseEntity<Task> unclaimTask(
            @PathVariable UUID id,
            @RequestHeader("X-User-Id") String userId) {

        log.warn("[TASK UNCLAIM INITIATED] Task bırakılıyor -> Task ID: {}, Bırakan Kullanıcı: {}", id, userId);
        Task task = workflowEngineService.unclaimTask(id, userId);
        log.info("[TASK UNCLAIM SUCCESS] Task havuza geri bırakıldı -> Task ID: {}", id);

        return ResponseEntity.ok(task);
    }
}