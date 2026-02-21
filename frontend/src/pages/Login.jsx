import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { login } from '../api/auth'

const styles = {
    page: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: '100vh',
        background: 'radial-gradient(ellipse at 50% 0%, rgba(0,212,160,0.08) 0%, #0d0f14 60%)',
    },
    card: {
        width: 400,
        padding: '40px 36px',
        background: '#141720',
        border: '1px solid #252937',
        borderRadius: 16,
        boxShadow: '0 24px 64px rgba(0,0,0,0.6)',
    },
    icon: {
        fontSize: 48,
        textAlign: 'center',
        marginBottom: 8,
    },
    title: {
        fontSize: 24,
        fontWeight: 600,
        textAlign: 'center',
        color: '#e8eaf0',
        marginBottom: 4,
    },
    subtitle: {
        fontSize: 13,
        textAlign: 'center',
        color: '#8892a4',
        marginBottom: 32,
    },
    label: {
        display: 'block',
        marginBottom: 6,
        fontSize: 13,
        fontWeight: 500,
        color: '#8892a4',
        letterSpacing: '0.04em',
        textTransform: 'uppercase',
    },
    input: {
        width: '100%',
        padding: '12px 14px',
        background: '#1e2130',
        border: '1px solid #252937',
        borderRadius: 8,
        color: '#e8eaf0',
        fontFamily: "'JetBrains Mono', monospace",
        fontSize: 14,
        outline: 'none',
        transition: 'border 0.2s',
        marginBottom: 20,
    },
    button: {
        width: '100%',
        padding: '13px',
        background: 'linear-gradient(135deg, #00d4a0, #00a87e)',
        border: 'none',
        borderRadius: 8,
        color: '#000',
        fontWeight: 700,
        fontSize: 15,
        cursor: 'pointer',
        letterSpacing: '0.02em',
        transition: 'opacity 0.2s, transform 0.1s',
    },
    error: {
        marginTop: 16,
        padding: '10px 14px',
        background: 'rgba(255,77,109,0.12)',
        border: '1px solid rgba(255,77,109,0.3)',
        borderRadius: 8,
        color: '#ff4d6d',
        fontSize: 13,
        textAlign: 'center',
    },
    hint: {
        marginTop: 20,
        padding: '10px 14px',
        background: 'rgba(0,212,160,0.06)',
        border: '1px solid rgba(0,212,160,0.15)',
        borderRadius: 8,
        color: '#00d4a0',
        fontSize: 12,
        textAlign: 'center',
        fontFamily: "'JetBrains Mono', monospace",
    },
}

export default function Login() {
    const navigate = useNavigate()
    const [username, setUsername] = useState('')
    const [password, setPassword] = useState('')
    const [error, setError] = useState('')
    const [loading, setLoading] = useState(false)

    async function handleSubmit(e) {
        e.preventDefault()
        setError('')
        setLoading(true)
        try {
            const data = await login(username, password)
            localStorage.setItem('token', data.access_token)
            localStorage.setItem('username', username)
            navigate('/')
        } catch (err) {
            setError(err.message)
        } finally {
            setLoading(false)
        }
    }

    return (
        <div style={styles.page}>
            <div style={styles.card}>
                <div style={styles.icon}>🖥️</div>
                <h1 style={styles.title}>Linux Executor</h1>
                <p style={styles.subtitle}>Secure browser-based terminal</p>

                <form onSubmit={handleSubmit}>
                    <label style={styles.label}>Username</label>
                    <input
                        id="username"
                        type="text"
                        placeholder="admin"
                        value={username}
                        onChange={e => setUsername(e.target.value)}
                        style={styles.input}
                        autoComplete="username"
                        autoFocus
                        onFocus={e => (e.target.style.borderColor = '#00d4a0')}
                        onBlur={e => (e.target.style.borderColor = '#252937')}
                    />

                    <label style={styles.label}>Password</label>
                    <input
                        id="password"
                        type="password"
                        placeholder="••••••••"
                        value={password}
                        onChange={e => setPassword(e.target.value)}
                        style={styles.input}
                        autoComplete="current-password"
                        onFocus={e => (e.target.style.borderColor = '#00d4a0')}
                        onBlur={e => (e.target.style.borderColor = '#252937')}
                    />

                    <button
                        id="login-btn"
                        type="submit"
                        style={{ ...styles.button, opacity: loading ? 0.7 : 1 }}
                        disabled={loading}
                    >
                        {loading ? 'Authenticating…' : '→ Connect'}
                    </button>
                </form>

                {error && <div style={styles.error}>⚠ {error}</div>}

                <div style={styles.hint}>
                    Demo credentials: admin / secret
                </div>
            </div>
        </div>
    )
}
