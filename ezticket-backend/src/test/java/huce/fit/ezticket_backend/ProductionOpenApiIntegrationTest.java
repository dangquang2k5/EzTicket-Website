package huce.fit.ezticket_backend;

import static org.assertj.core.api.Assertions.assertThat;

import huce.fit.ezticket_backend.support.IntegrationTestSupport;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.test.context.ActiveProfiles;

@ActiveProfiles(profiles = {"prod", "test"}, inheritProfiles = false)
class ProductionOpenApiIntegrationTest extends IntegrationTestSupport {

    @ParameterizedTest
    @ValueSource(strings = {"/swagger-ui.html", "/swagger-ui/index.html", "/v3/api-docs",
            "/v3/api-docs.yaml", "/v3/api-docs/swagger-config", "/webjars/swagger-ui/index.html"})
    void documentation_productionAndTestProfiles_deniesEvenAnAuthenticatedAdmin(String path) {
        var admin = newAdmin("openapi-admin@example.test");
        assertThat(getForString(path, adminTokenFor(admin.getEmail())).getStatusCode().value()).isEqualTo(403);
    }
}
