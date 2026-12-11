package huce.fit.ezticket_backend.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import huce.fit.ezticket_backend.dto.category.CategoryDto;
import huce.fit.ezticket_backend.entity.Category;
import huce.fit.ezticket_backend.repository.CategoryRepository;
import huce.fit.ezticket_backend.repository.EventRepository;
import java.time.LocalDateTime;
import java.util.List;
import org.junit.jupiter.api.Test;

class CategoriesServiceTest {

    @Test
    void listCategories_repositoryReturnsNewestFirst_preservesOrder() {
        CategoryRepository categoryRepository = mock(CategoryRepository.class);
        EventRepository eventRepository = mock(EventRepository.class);

        LocalDateTime now = LocalDateTime.of(2026, 11, 26, 10, 0);
        Category newest = Category.builder().id(3L).name("Sports").slug("sports").createdAt(now.plusMinutes(2)).build();
        Category middle = Category.builder().id(2L).name("Workshop").slug("workshop").createdAt(now.plusMinutes(1)).build();
        Category oldest = Category.builder().id(1L).name("Music").slug("music").createdAt(now).build();

        when(categoryRepository.findAllByOrderByCreatedAtDescIdDesc()).thenReturn(List.of(newest, middle, oldest));
        when(eventRepository.countEventsGroupedByCategoryId()).thenReturn(List.<Object[]>of(new Object[]{1L, 4L}));

        CategoriesService service = new CategoriesService(categoryRepository, eventRepository);
        List<CategoryDto> result = service.listCategories();

        verify(categoryRepository).findAllByOrderByCreatedAtDescIdDesc();
        assertThat(result).extracting(CategoryDto::getId).containsExactly(3L, 2L, 1L);
        assertThat(result).extracting(CategoryDto::getEventCount).containsExactly(0L, 0L, 4L);
    }
}
