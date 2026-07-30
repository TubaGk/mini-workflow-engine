package com.workflow.engine.model;

import jakarta.persistence.*;
import lombok.Data;
import org.hibernate.annotations.CreationTimestamp;
import java.time.LocalDateTime;
import java.util.UUID;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
@Entity
@Table(name = "tasks", indexes = {
        @Index(name = "idx_tasks_instance_node", columnList = "instance_id, node_id"),
        @Index(name = "idx_tasks_assignee_pending", columnList = "assignee_role, ended_at"),
        @Index(name = "idx_tasks_instance_open", columnList = "instance_id, ended_at")
})
public class Task {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "instance_id", nullable = false)
    private ProcessInstance processInstance;

    @Column(name = "node_id", nullable = false)
    private String nodeId;

    @Column(name = "task_name")
    private String taskName;

    @Column(name = "task_subject")
    private String taskSubject;

    @Column(name = "task_type")
    private String taskType;

    @Column(name = "assignee_role")
    private String assigneeRole;

    @Column(name = "assignee_user")
    private String assigneeUser;

    @CreationTimestamp
    @Column(name = "started_at", updatable = false)
    private LocalDateTime startedAt;

    @Column(name = "ended_at")
    private LocalDateTime endedAt;

    @Column(name = "completed_by")
    private String completedBy;

    @Column(name = "suspended", nullable = false)
    private boolean suspended = false;

    @Version
    private Long version;

    @Transient
    public UUID getInstanceId() {
        return processInstance != null ? processInstance.getId() : null;
    }

}
