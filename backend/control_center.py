import httpx
client = httpx.AsyncClient(timeout=httpx.Timeout(2.0))
import env

async def turn_on():
  resp = await client.get(f"{env.SERVER_URL}/turnOn")
  return resp

async def turn_off():
  resp = await client.get(f"{env.SERVER_URL}/turnOff")
  return resp

async def open_fence():
  resp = await client.get(f"{env.SERVER_URL}/fence/on")
  return resp

async def close_fence():
  resp = await client.get(f"{env.SERVER_URL}/fence/off")
  return resp

async def open_door():
  resp = await client.get(f"{env.SERVER_URL}/door/on")
  return resp

async def close_door():
  resp = await client.get(f"{env.SERVER_URL}/door/off")
  return resp