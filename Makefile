.PHONY: up down docker.up docker.down

up: docker.up
down: docker.down

docker.up:
	docker compose up --build $(if $(filter yes,$(background)),--wait)
ifeq ($(background),yes)
ifeq ($(log),yes)
	docker compose logs -f
endif
endif

docker.down:
	docker compose down
