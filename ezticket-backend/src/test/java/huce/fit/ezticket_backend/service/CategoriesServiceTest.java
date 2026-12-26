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
        when(eventRepository.countEventsGroupedByCategoryId()).thenReturn(List.<Object[]>of(new Object[]{1L, 2L}));

        CategoriesService service = new CategoriesService(categoryRepository, eventRepository, event -> {});
        List<CategoryDto> result = service.listCategories();

        verify(categoryRepository).findAllByOrderByCreatedAtDescIdDesc();
        assertThat(result).extracting(CategoryDto::getId).containsExactly(3L, 2L, 1L);
        assertThat(result).extracting(CategoryDto::getEventCount).containsExactly(0L, 0L, 2L);
    }

    @Test
    void createCategory_duplicateName_rejectsBeforeSave() {
        var repository = mock(CategoryRepository.class);
        when(repository.existsByName("Âm nhạc")).thenReturn(true);
        var request = huce.fit.ezticket_backend.dto.category.CategoryReq.builder().name("Âm nhạc").slug("music").build();
        var service = new CategoriesService(repository, mock(EventRepository.class), event -> {});
        org.assertj.core.api.Assertions.assertThatThrownBy(() -> service.createCategory(request))
                .extracting("errorCode").isEqualTo("NAME_EXISTS");
        verify(repository, org.mockito.Mockito.never()).save(org.mockito.ArgumentMatchers.any());
    }

    @Test
    void setActive_repeatedDisable_preservesCategoryAndPublishesOnce() {
        var categories = mock(CategoryRepository.class);
        var events = mock(EventRepository.class);
        var publisher = mock(org.springframework.context.ApplicationEventPublisher.class);
        var category = Category.builder().id(1L).name("Music").build();
        when(categories.findById(1L)).thenReturn(java.util.Optional.of(category));
        when(events.findIdsByCategoryId(1L)).thenReturn(java.util.Set.of(8L, 9L));
        var service = new CategoriesService(categories, events, publisher);
        assertThat(category.isActive()).isTrue();
        assertThat(service.setActive(1L, false).isActive()).isFalse();
        assertThat(service.setActive(1L, false).isActive()).isFalse();
        verify(categories).saveAndFlush(category);
        verify(publisher).publishEvent(new huce.fit.ezticket_backend.event.InventoryChangedEvent(
                java.util.Set.of(8L, 9L), "CATEGORY_DISABLED"));
    }
}
