package com.workflow.engine.dto;

import java.util.Map;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class StartProcessInstanceRequest {

    private Map<String, Object> variables;

    private String startedBy;
}
