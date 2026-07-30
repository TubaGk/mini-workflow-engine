package com.workflow.engine.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.util.List;
import java.util.Map;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class DeployDefinitionRequest {

    @NotBlank(message = "processKey alanı boş olamaz!")
    private String processKey;

    @NotBlank(message = "processName alanı boş olamaz!")
    private String processName;

    @NotBlank(message = "startNode alanı boş olamaz!")
    private String startNode;

    @NotNull(message = "nodes alanı zorunludur!")
    private Map<String, Object> nodes;

    private List<Map<String, Object>> formSchema;
}
