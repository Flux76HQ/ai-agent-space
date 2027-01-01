import { buildApp } from './app.ts'
import { config } from './config.ts'

process.umask(0o077)
const cfg = config(process.env)
const app = await buildApp(cfg, '/data/space.sqlite')
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => void app.close())
await app.listen({ host: '0.0.0.0', port: 3000 })
