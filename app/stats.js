import { MongoClient } from 'mongodb'

export function configured() {
  return Boolean(process.env.MONGODB_URI?.trim())
}

async function connect() {
  const client = new MongoClient(process.env.MONGODB_URI.trim(), {
    maxPoolSize: 8,
    serverSelectionTimeoutMS: 4000,
    connectTimeoutMS: 4000,
    socketTimeoutMS: 6000,
  })
  try {
    await client.connect()
    const db = client.db('img2am')
    await db.collection('visitors').createIndex({lastSeen: 1})
    return db
  } catch (error) {
    await client.close()
    throw error
  }
}

function database() {
  // Share the connection pool across requests and development reloads.
  globalThis.img2amDb ??= connect().catch(error => {
    delete globalThis.img2amDb
    throw error
  })
  return globalThis.img2amDb
}

export async function recordVisit(id) {
  const db = await database()
  const visitors = db.collection('visitors')
  const now = new Date()
  await visitors.updateOne({_id:id}, {$max:{lastSeen:now}}, {upsert:true})
  const [total, online, conversions] = await Promise.all([
    visitors.estimatedDocumentCount(),
    visitors.countDocuments({lastSeen:{$gte:new Date(now.getTime()-120000)}}),
    db.collection('counters').findOne({_id:'conversions'})
  ])
  return {total, online, converted:conversions?.count ?? 0}
}

export async function recordConversion() {
  try {
    const db = await database()
    await db.collection('counters').updateOne(
      {_id:'conversions'}, {$inc:{count:1}}, {upsert:true}
    )
  } catch {
    console.warn('MongoDB unavailable. Conversion was not counted.')
  }
}
