package com.workflow.engine.model;

import jakarta.persistence.*;
import lombok.Data;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

@Entity
@Table(name = "process_instances")
@Data
public class ProcessInstance {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne
    @JoinColumn(name = "definition_id", nullable = false)
    private ProcessDefinition definition;

    private String status;

    @Column(name = "current_node_id")
    private String currentNodeId; //--------------------------------

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb")
    private Map<String, Object> variables;

    @Column(name = "started_by")
    private String startedBy;

    @CreationTimestamp
    @Column(name = "started_at", updatable = false)
    private LocalDateTime startedAt;

    @Version
    private Long version;

    @Column(name = "termination_reason")
    private String terminationReason;

    // Kayıt DB'ye yazılmadan önce boş bir map garantiliyoruz değişkensiz süreçler için
    @PrePersist
    private void ensureVariablesInitialized() {
        if (this.variables == null) {
            this.variables = new HashMap<>();
        }
    }
}
