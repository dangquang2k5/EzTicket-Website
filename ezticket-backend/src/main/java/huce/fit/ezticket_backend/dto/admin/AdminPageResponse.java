package huce.fit.ezticket_backend.dto.admin;

import java.util.List;

public record AdminPageResponse<T>(List<T> content, long totalElements, long totalPages, int number, int size) { }
