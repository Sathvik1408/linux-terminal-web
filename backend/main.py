import json
from datetime import timedelta
from fastapi import FastAPI, WebSocket, WebSocketDisconnect, Depends, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm
from auth import authenticate_user, create_access_token, verify_token, ACCESS_TOKEN_EXPIRE_MINUTES
from executor import SandboxSession

app = FastAPI(title="Linux Command Executor API", version="2.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="token")


# ─────────────────────────────────────────────────────
# REST endpoints
# ─────────────────────────────────────────────────────

@app.post("/token")
async def login(form_data: OAuth2PasswordRequestForm = Depends()):
    user = authenticate_user(form_data.username, form_data.password)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    token = create_access_token(
        data={"sub": user["username"]},
        expires_delta=timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES),
    )
    return {"access_token": token, "token_type": "bearer"}


@app.get("/me")
async def me(token: str = Depends(oauth2_scheme)):
    username = verify_token(token)
    return {"username": username}


@app.get("/health")
async def health():
    return {"status": "ok"}


# ─────────────────────────────────────────────────────
# WebSocket: real-time command execution
# One persistent container per WebSocket session
# ─────────────────────────────────────────────────────

@app.websocket("/ws/execute")
async def ws_execute(websocket: WebSocket):
    await websocket.accept()
    session: SandboxSession | None = None

    # --- Auth: first message must contain the JWT ---
    try:
        auth_msg = await websocket.receive_text()
        auth_data = json.loads(auth_msg)
        token = auth_data.get("token", "")
        username = verify_token(token)
    except Exception:
        await websocket.send_text(json.dumps({"type": "auth", "status": "error", "message": "Unauthorized"}))
        await websocket.close(code=4001)
        return

    # --- Spin up a persistent sandbox container for this session ---
    try:
        session = SandboxSession(username)
        session.start()
        await websocket.send_text(json.dumps({
            "type": "auth",
            "status": "ok",
            "username": username,
            "cwd": session.cwd,
        }))
    except Exception as e:
        await websocket.send_text(json.dumps({"type": "error", "message": f"Failed to start sandbox: {e}"}))
        await websocket.close()
        return

    # --- Main message loop ---
    try:
        while True:
            raw = await websocket.receive_text()
            data = json.loads(raw)
            command = data.get("command", "").strip()

            if not command:
                continue

            await websocket.send_text(json.dumps({"type": "start"}))

            for chunk in session.exec_command(command):
                await websocket.send_text(json.dumps({"type": "output", "data": chunk}))

            # Send updated CWD so the frontend can update the prompt
            await websocket.send_text(json.dumps({"type": "done", "cwd": session.cwd}))

    except WebSocketDisconnect:
        pass
    except Exception as e:
        try:
            await websocket.send_text(json.dumps({"type": "error", "message": str(e)}))
        except Exception:
            pass
    finally:
        # Always destroy the container when session ends
        if session:
            session.stop()
