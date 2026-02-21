# Web-Based Linux Command Executor 🐧

A professional, full-stack terminal application that allows users to execute Linux commands securely from a web browser. Commands are processed in real-time and executed inside isolated, ephemeral Docker containers.

## 🌟 Key Features

- **🖥️ Interactive Web Terminal**: Full-featured terminal experience using `xterm.js` with ANSI color support and command history.
- **⚡ Real-Time Streaming**: Command output is streamed instantly via WebSockets for a responsive feel.
- **🔒 Secure Sandboxing**: Each session runs in an isolated Docker container with strict resource limits and no network access.
- **📁 Persistent Sessions**: State like current directory (`cd`) and created files are preserved during your active terminal session.
- **👥 JWT Authentication**: Secure login flow with token-based authorization.
- **☸️ Cloud-Native ready**: Includes Docker Compose for local development and Kubernetes manifests for production deployment.

## 🛠️ Technology Stack

| Layer | Technology |
|---|---|
| **Frontend** | React, Vite, xterm.js |
| **Backend** | FastAPI (Python), WebSockets |
| **Security** | JWT (jose), Bcrypt |
| **Sandbox** | Docker (Alpine Linux) |
| **Orchestration** | Docker Compose, Kubernetes |

## 🚀 Getting Started

### Prerequisites

- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (ensure it's running in Linux containers mode).

### Quick Start (Local Development)

1. Clone the repository and navigate to the directory.
2. Run the application using Docker Compose:
   ```bash
   docker-compose up --build
   ```
3. Open your browser and navigate to: **[http://localhost:3000](http://localhost:3000)**
4. Login with the default credentials:
   - **Username**: `admin`
   - **Password**: `secret`

## 📂 Project Structure

```text
├── backend/          # FastAPI server & Command Execution logic
├── frontend/         # React application & xterm.js UI
├── sandbox/          # Minimal Alpine Linux image for command execution
├── k8s/              # Kubernetes Deployment & Service manifests
└── docker-compose.yml # Local development orchestration
```

## 🔐 Security Model

The application is built with security as a priority:

- **Container Isolation**: Commands execute in a non-privileged Alpine container.
- **Resource Limits**: Configured with strict memory (128M) and CPU limits.
- **Network Isolation**: Sandbox containers have no internet/network access.
- **Command Filtering**: A regex-based filter blocks high-risk commands (e.g., `rm -rf /`).
- **Security Options**: Uses `--cap-drop=ALL` and `no-new-privileges` to prevent escalation.

---

> [!WARNING]
> This application is intended for demonstration and educational purposes. Ensure the `SECRET_KEY` in `backend/auth.py` is changed before any production deployment.
