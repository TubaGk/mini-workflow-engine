package com.workflow.engine.repository;

import com.workflow.engine.model.ProcessDefinition;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface ProcessDefinitionRepository extends JpaRepository<ProcessDefinition, UUID> {
    Optional<ProcessDefinition> findFirstByProcessKeyOrderByVersionDesc(String processKey);
    Optional<ProcessDefinition> findByProcessKeyAndIsActiveTrue(String processKey);
}