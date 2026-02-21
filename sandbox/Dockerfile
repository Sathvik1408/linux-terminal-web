FROM alpine:3.19

# Install basic Linux utilities for users to explore
RUN apk add --no-cache \
    bash \
    curl \
    wget \
    grep \
    coreutils \
    findutils \
    procps \
    net-tools \
    python3 \
    jq

# Non-root user for safety
RUN adduser -D appuser
USER appuser

WORKDIR /home/appuser

CMD ["/bin/bash"]
