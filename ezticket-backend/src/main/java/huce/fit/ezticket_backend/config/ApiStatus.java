package huce.fit.ezticket_backend.config;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/** Response metadata for OpenAPI only. The controller still chooses the actual HTTP response. */
@Target(ElementType.METHOD)
@Retention(RetentionPolicy.RUNTIME)
public @interface ApiStatus {
    int success() default 200;
    int[] errors() default {};
}
