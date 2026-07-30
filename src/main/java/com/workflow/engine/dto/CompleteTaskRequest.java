package com.workflow.engine.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.util.Map;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class CompleteTaskRequest {

    @NotBlank(message = "completedBy alanı boş olamaz!")
    private String completedBy;

    @NotNull(message = "variables alanı zorunludur!")
    private Map<String, Object> variables;

}