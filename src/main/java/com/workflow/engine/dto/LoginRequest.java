package com.workflow.engine.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class LoginRequest {

    @NotBlank(message = "username alanı boş olamaz!")
    private String username;

    @NotBlank(message = "password alanı boş olamaz!")
    private String password;
}
