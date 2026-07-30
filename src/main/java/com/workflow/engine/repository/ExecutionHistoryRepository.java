package com.workflow.engine.repository;

import com.workflow.engine.model.ExecutionHistory;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface ExecutionHistoryRepository extends JpaRepository<ExecutionHistory, Long> {
    Optional<ExecutionHistory> findFirstByProcessInstanceIdAndNodeIdAndExitedAtIsNull(UUID instanceId, String nodeId);

    List<ExecutionHistory> findByProcessInstanceIdOrderByExitedAtAsc(UUID instanceId);

    List<ExecutionHistory> findByProcessInstanceIdAndExitedAtIsNull(UUID instanceId);
}
