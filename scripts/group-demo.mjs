// Run a separate local-only demo without changing the registered live games.
import {resolve} from 'node:path'
import {sandbox} from '../tests/foundry/sandbox.mjs'

const app=sandbox({web:true})
process.on('exit',app.dispose)
process.env.DB_FILE=resolve('.data/group-demo.sqlite')
process.env.PORT||='3015'
process.argv.splice(2,0,'--host','127.0.0.1')
await app.load('server/local.mjs')
