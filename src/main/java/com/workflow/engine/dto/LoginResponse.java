package com.workflow.engine.dto;

import com.workflow.engine.model.Department;
import com.workflow.engine.model.Role;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class LoginResponse {

    private String username;
    private String email;
    private Role role;
    private Department department;

    public LoginResponse(String username, String email, Role role, Department department) {
        this.username = username;
        this.email = email;
        this.role = role;
        this.department = department;
    }
}
