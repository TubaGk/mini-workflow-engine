package com.workflow.engine.repository;

import com.workflow.engine.model.Task;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface TaskRepository extends JpaRepository<Task, UUID> {

    boolean existsByProcessInstanceIdAndNodeIdAndEndedAtIsNull(UUID instanceId, String nodeId);

    //Sadece sahipsiz Rol Görevleri
    @Query("SELECT t FROM Task t WHERE t.assigneeRole = :role " +
            "AND t.assigneeUser IS NULL " +
            "AND t.endedAt IS NULL " +
            "AND t.suspended = false " +
            "ORDER BY t.startedAt ASC")
    List<Task> findUnclaimedTasksByRole(@Param("role") String role);

    //Sadece Belirli Kullanıcı Görevleir
    @Query("SELECT t FROM Task t WHERE t.assigneeRole = :role " +
            "AND t.assigneeUser = :userId " +
            "AND t.endedAt IS NULL " +
            "AND t.suspended = false " +
            "ORDER BY t.startedAt ASC")
    List<Task> findClaimedTasksByRoleAndUserId(@Param("role") String role, @Param("userId") String userId);

    List<Task> findByProcessInstanceIdAndEndedAtIsNull(UUID instanceId);
}