# Project instructions

## Run project commands only in containers

All tests and all commands that execute, build, lint, format, type-check, or otherwise validate project code must run inside a Docker or Podman container. Never run project tests or tooling directly on the host, in the host Python installation, or in a host virtual environment. Do not install project dependencies on the host.

The host may be used for editing files and invoking the Docker or Podman client. The actual project command must execute in a container.

Build the project image and run the complete test suite inside it:

```sh
docker build -f Containerfile -t filaments-warehouse-tests .
docker run --rm filaments-warehouse-tests python -m pytest tests/ -q
```

Equivalent Podman commands:

```sh
podman build -f Containerfile -t filaments-warehouse-tests .
podman run --rm filaments-warehouse-tests python -m pytest tests/ -q
```

When adding or changing a test, update the container-based CI workflow as needed. Do not add host-based test, lint, build, or dependency-install steps to CI.
