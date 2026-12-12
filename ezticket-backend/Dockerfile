FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /build
COPY pom.xml .
COPY src/main src/main
RUN --mount=type=cache,target=/root/.m2/repository mvn -B -ntp -Dmaven.test.skip=true package

FROM eclipse-temurin:21-jre-jammy
RUN apt-get update && apt-get install -y --no-install-recommends fonts-dejavu-core \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --system ezticket && useradd --system --gid ezticket ezticket
WORKDIR /app
RUN install -d -o ezticket -g ezticket /app/storage
COPY --from=build /build/target/*.jar /app/backend.jar
USER ezticket
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "/app/backend.jar"]
