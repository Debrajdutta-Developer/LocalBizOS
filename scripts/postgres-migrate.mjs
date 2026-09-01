import fs from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'
import pg from 'pg'

const { Client } = pg
const url=process.env.DATABASE_URL
if(!url)throw new Error('DATABASE_URL is required')
const ssl=String(process.env.PG_SSL||'1')==='1'?{rejectUnauthorized:String(process.env.PG_SSL_REJECT_UNAUTHORIZED||'1')==='1'}:false
const client=new Client({connectionString:url,ssl})
await client.connect()
try{
  const dir=path.resolve('migrations/postgres')
  const files=(await fs.readdir(dir)).filter(f=>/^\d+_.*\.sql$/.test(f)).sort()
  await client.query(`CREATE TABLE IF NOT EXISTS localbiz_schema_migrations(filename text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`)
  for(const file of files){
    const done=await client.query('SELECT 1 FROM localbiz_schema_migrations WHERE filename=$1',[file])
    if(done.rowCount){console.log(`skip ${file}`);continue}
    let sql=await fs.readFile(path.join(dir,file),'utf8')
    sql=sql.replace(/^\s*BEGIN\s*;?/i,'').replace(/COMMIT\s*;?\s*$/i,'')
    console.log(`apply ${file}`)
    await client.query('BEGIN')
    try{await client.query(sql);await client.query('INSERT INTO localbiz_schema_migrations(filename) VALUES($1)',[file]);await client.query('COMMIT')}
    catch(e){await client.query('ROLLBACK');throw e}
  }
  console.log('PostgreSQL migrations complete')
}finally{await client.end()}
