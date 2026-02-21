import { useEffect, useRef, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { Terminal } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import { WebLinksAddon } from '@xterm/addon-web-links'
import '@xterm/xterm/css/xterm.css'
import { logout, getToken } from '../api/auth'

const WS_URL = import.meta.env.VITE_WS_URL || `${window.location.protocol === 'https:' ? 'wss' : 'ws'}://${window.location.host}`
const username = localStorage.getItem('username') || 'user'

export default function TerminalPage() {
    const navigate = useNavigate()
    const containerRef = useRef(null)
    const termRef = useRef(null)
    const wsRef = useRef(null)
    const inputBufferRef = useRef('')
    const historyRef = useRef([])
    const historyIndexRef = useRef(-1)
    const pendingRef = useRef(false)
    const cwdRef = useRef('~')

    const writePrompt = useCallback((term, cwd) => {
        const dir = (cwd || cwdRef.current).replace('/home/appuser', '~')
        term.write(`\r\n\x1b[1;32m${username}@sandbox\x1b[0m:\x1b[1;34m${dir}\x1b[0m$ `)
    }, [])

    // Initialise xterm + connect WebSocket
    useEffect(() => {
        const term = new Terminal({
            cursorBlink: true,
            fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
            fontSize: 14,
            lineHeight: 1.4,
            theme: {
                background: '#0d0f14',
                foreground: '#e8eaf0',
                cursor: '#00d4a0',
                cursorAccent: '#0d0f14',
                selectionBackground: 'rgba(0,212,160,0.25)',
                black: '#1a1d27',
                brightBlack: '#3a3f52',
                red: '#ff4d6d',
                brightRed: '#ff6b81',
                green: '#00d4a0',
                brightGreen: '#00ffbb',
                yellow: '#fca044',
                brightYellow: '#ffd080',
                blue: '#5e9eff',
                brightBlue: '#82b4ff',
                magenta: '#c47aff',
                brightMagenta: '#d89fff',
                cyan: '#00cfcf',
                brightCyan: '#00e8e8',
                white: '#e8eaf0',
                brightWhite: '#ffffff',
            },
        })
        const fitAddon = new FitAddon()
        const linksAddon = new WebLinksAddon()
        term.loadAddon(fitAddon)
        term.loadAddon(linksAddon)
        term.open(containerRef.current)
        fitAddon.fit()
        termRef.current = term

        // Resize listener
        const resizeObs = new ResizeObserver(() => fitAddon.fit())
        resizeObs.observe(containerRef.current)

        // Banner
        term.writeln('\x1b[1;32m╔══════════════════════════════════════════╗\x1b[0m')
        term.writeln('\x1b[1;32m║  🐧 Web-Based Linux Command Executor      ║\x1b[0m')
        term.writeln('\x1b[1;32m║  Commands run in isolated Docker containers║\x1b[0m')
        term.writeln('\x1b[1;32m╚══════════════════════════════════════════╝\x1b[0m')
        term.writeln('')
        term.writeln('\x1b[33mType a command and press Enter. Type \x1b[1mlogout\x1b[22m to exit.\x1b[0m')

        // --- WebSocket Connection ---
        const token = getToken()
        const ws = new WebSocket(`${WS_URL}/ws/execute`)
        wsRef.current = ws

        ws.onopen = () => {
            ws.send(JSON.stringify({ token }))
        }

        ws.onmessage = (event) => {
            let msg
            try {
                msg = JSON.parse(event.data)
            } catch (e) {
                // Non-JSON frame (e.g. proxy error page) — show raw text
                term.writeln(`\x1b[1;31m[Protocol error] Unexpected server message: ${event.data.slice(0, 120)}\x1b[0m`)
                return
            }
            if (msg.type === 'auth') {
                if (msg.status === 'ok') {
                    writePrompt(term)
                } else {
                    term.writeln('\x1b[1;31mAuthentication failed. Redirecting to login…\x1b[0m')
                    setTimeout(() => { logout(); navigate('/login') }, 1500)
                }
            } else if (msg.type === 'output') {
                term.write(msg.data)
            } else if (msg.type === 'done') {
                if (msg.cwd) cwdRef.current = msg.cwd
                pendingRef.current = false
                writePrompt(term, msg.cwd)
            } else if (msg.type === 'error') {
                term.writeln(`\x1b[1;31m[Error] ${msg.message}\x1b[0m`)
                pendingRef.current = false
                writePrompt(term)
            } else if (msg.type === 'start') {
                // command started — nothing to display
            }
        }

        ws.onclose = () => {
            term.writeln('\r\n\x1b[33m[WebSocket disconnected]\x1b[0m')
        }

        ws.onerror = () => {
            term.writeln('\r\n\x1b[1;31m[Connection error — is the backend running?]\x1b[0m')
        }

        // --- Keyboard handling ---
        term.onKey(({ key, domEvent }) => {
            if (pendingRef.current) return

            const code = domEvent.keyCode
            const buf = inputBufferRef.current

            if (code === 13) {
                // Enter
                const cmd = buf.trim()
                term.write('\r\n')
                inputBufferRef.current = ''
                historyIndexRef.current = -1

                if (cmd === 'logout' || cmd === 'exit') {
                    logout()
                    navigate('/login')
                    return
                }
                if (cmd === 'clear') {
                    term.clear()
                    writePrompt(term)
                    return
                }

                if (cmd) {
                    historyRef.current.unshift(cmd)
                    if (historyRef.current.length > 100) historyRef.current.pop()
                    pendingRef.current = true
                    ws.send(JSON.stringify({ command: cmd }))
                } else {
                    writePrompt(term)
                }

            } else if (code === 8) {
                // Backspace
                if (buf.length > 0) {
                    inputBufferRef.current = buf.slice(0, -1)
                    term.write('\b \b')
                }
            } else if (code === 38) {
                // Arrow Up — history
                const idx = historyIndexRef.current + 1
                if (idx < historyRef.current.length) {
                    historyIndexRef.current = idx
                    // Clear current line
                    term.write('\r\x1b[K')
                    writePrompt(term)
                    const cmd = historyRef.current[idx]
                    inputBufferRef.current = cmd
                    term.write(cmd)
                }
            } else if (code === 40) {
                // Arrow Down — history
                const idx = historyIndexRef.current - 1
                term.write('\r\x1b[K')
                writePrompt(term)
                if (idx >= 0) {
                    historyIndexRef.current = idx
                    const cmd = historyRef.current[idx]
                    inputBufferRef.current = cmd
                    term.write(cmd)
                } else {
                    historyIndexRef.current = -1
                    inputBufferRef.current = ''
                }
            } else if (!domEvent.ctrlKey && !domEvent.altKey) {
                inputBufferRef.current += key
                term.write(key)
            }
        })

        return () => {
            resizeObs.disconnect()
            ws.close()
            term.dispose()
        }
    }, [navigate, writePrompt])

    function handleLogout() {
        logout()
        navigate('/login')
    }

    return (
        <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', background: '#0d0f14' }}>
            {/* Top bar */}
            <div style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                padding: '0 20px', height: 48, flexShrink: 0,
                background: '#141720', borderBottom: '1px solid #252937',
            }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span style={{ fontSize: 20 }}>🐧</span>
                    <span style={{ fontWeight: 600, color: '#e8eaf0', fontSize: 14 }}>Linux Command Executor</span>
                    <span style={{
                        padding: '2px 10px', borderRadius: 999,
                        background: 'rgba(0,212,160,0.1)', border: '1px solid rgba(0,212,160,0.2)',
                        color: '#00d4a0', fontSize: 11, fontFamily: 'JetBrains Mono',
                    }}>SANDBOX</span>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                    <span style={{ color: '#8892a4', fontSize: 13 }}>
                        🔒 Isolated · {username}
                    </span>
                    <button
                        onClick={handleLogout}
                        style={{
                            padding: '6px 14px', borderRadius: 6, border: '1px solid #252937',
                            background: 'transparent', color: '#ff4d6d', fontSize: 13,
                            cursor: 'pointer', fontFamily: 'inherit',
                            transition: 'background 0.2s',
                        }}
                        onMouseEnter={e => e.target.style.background = 'rgba(255,77,109,0.1)'}
                        onMouseLeave={e => e.target.style.background = 'transparent'}
                    >
                        Logout
                    </button>
                </div>
            </div>

            {/* Terminal container */}
            <div style={{ flex: 1, padding: 12, overflow: 'hidden' }}>
                <div
                    ref={containerRef}
                    style={{
                        height: '100%', borderRadius: 10,
                        border: '1px solid #252937',
                        overflow: 'hidden',
                        boxShadow: '0 4px 32px rgba(0,0,0,0.4)',
                    }}
                />
            </div>

            {/* Status bar */}
            <div style={{
                height: 28, padding: '0 20px',
                display: 'flex', alignItems: 'center', gap: 20,
                background: '#0a0c10', borderTop: '1px solid #1a1d27',
                fontSize: 11, color: '#3a3f52', fontFamily: 'JetBrains Mono',
            }}>
                <span style={{ color: '#00d4a0' }}>● connected</span>
                <span>network: disabled</span>
                <span>mem: 64m</span>
                <span>cpu: 0.5 core</span>
            </div>
        </div>
    )
}
