package huce.fit.ezticket_backend.dto.category;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class CategoryReq {
    @NotBlank(message = "Tên danh mục không được trống")
    @Size(max = 100)
    private String name;

    @NotBlank(message = "Slug không được trống")
    @Size(max = 150)
    private String slug;

    @Size(max = 2000)
    private String description;
}
