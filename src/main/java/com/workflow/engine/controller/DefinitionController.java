package com.workflow.engine.controller;

import com.workflow.engine.dto.DeployDefinitionRequest;
import com.workflow.engine.model.ProcessDefinition;
import com.workflow.engine.repository.ProcessDefinitionRepository;
import jakarta.validation.Valid;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Optional;

@Slf4j
@RestController
@RequestMapping("/definitions")
public class DefinitionController {

    @Autowired
    private ProcessDefinitionRepository repository;

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ProcessDefinition deployDefinition(
            @Valid @RequestBody DeployDefinitionRequest request,
            @RequestHeader(value = "X-User-Id", defaultValue = "sistem_admin") String currentUser) {

        log.info("[DEPLOY INITIATED] Yeni süreç tanımı dağıtılıyor -> ProcessKey: {}, Yapan: {}",
                request.getProcessKey(), currentUser);

        Optional<ProcessDefinition> latestOpt = repository.findFirstByProcessKeyOrderByVersionDesc(request.getProcessKey());

        ProcessDefinition newDef = new ProcessDefinition();
        newDef.setProcessKey(request.getProcessKey());
        newDef.setProcessName(request.getProcessName());
        newDef.setStartNode(request.getStartNode());
        newDef.setNodes(request.getNodes());
        newDef.setFormSchema(request.getFormSchema());

        if (latestOpt.isPresent()) {
            ProcessDefinition oldLatest = latestOpt.get();
            oldLatest.setActive(false);
            repository.save(oldLatest);

            newDef.setVersion(oldLatest.getVersion() + 1);
            log.info("[DEPLOY VERSION UPGRADE] Eski versiyon ({}) pasife çekildi, yeni versiyon ({}) oluşturuluyor.",
                    oldLatest.getVersion(), newDef.getVersion());
        } else {
            newDef.setVersion(1);
            log.info("[DEPLOY FIRST VERSION] İlk versiyon (v1) oluşturuluyor.");
        }

        newDef.setActive(true);
        newDef.setCreatedBy(currentUser);

        ProcessDefinition saved = repository.save(newDef);
        log.info("[DEPLOY SUCCESS] Süreç tanımı başarıyla yayınlandı -> ID: {}, Key: {}, Versiyon: {}",
                saved.getId(), saved.getProcessKey(), saved.getVersion());

        return saved;
    }

    @GetMapping
    public List<ProcessDefinition> getAllDefinitions() {
        log.info("[DEFINITION FETCH ALL] Tüm süreç tanımları listeleniyor.");
        return repository.findAll();
    }
}