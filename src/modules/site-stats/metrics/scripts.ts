// Seeds a missing total from PostgreSQL plus any still-pending increments, so
// an evicted total key never loses increments waiting in the pending hash.
export const incrementScript = `
local total = redis.call('GET', KEYS[1])
if not total then
  local pending = redis.call('HVALS', KEYS[2])
  local pendingTotal = 0
  for _, value in ipairs(pending) do
    pendingTotal = pendingTotal + tonumber(value)
  end
  total = tonumber(ARGV[1]) + pendingTotal
end
total = tonumber(total) + tonumber(ARGV[2])
redis.call('SET', KEYS[1], total)
redis.call('HINCRBY', KEYS[2], ARGV[3], ARGV[2])
return total
`

export const seedTotalScript = `
local total = redis.call('GET', KEYS[1])
if not total then
  local pending = redis.call('HVALS', KEYS[2])
  local pendingTotal = 0
  for _, value in ipairs(pending) do
    pendingTotal = pendingTotal + tonumber(value)
  end
  total = tonumber(ARGV[1]) + pendingTotal
  redis.call('SET', KEYS[1], total)
end
return total
`

// Draining reads and deletes the pending hash atomically, so two replicas do
// not flush the same increment twice.
export const drainScript = `
local entries = redis.call('HGETALL', KEYS[1])
if #entries > 0 then redis.call('DEL', KEYS[1]) end
return entries
`

export const restoreScript = `
for index = 1, #ARGV, 2 do
  redis.call('HINCRBY', KEYS[1], ARGV[index], ARGV[index + 1])
end
return 1
`
