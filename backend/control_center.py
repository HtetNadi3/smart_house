import httpx

client = httpx.AsyncClient(timeout=httpx.Timeout(10.0))
import env
from states.control_center_state import hardware_state


async def reset():
    hardware_state.is_light_on = False
    hardware_state.is_fence_open = False
    hardware_state.is_door_open = False

async def turn_on():
    if hardware_state.is_light_on:
        return {"message": "Light is already on"}
    hardware_state.is_light_on = True
    resp = await client.get(f"{env.SERVER_URL}/turnOn")
    resp.raise_for_status()
    try:
        return resp.json()
    except ValueError:
        # target device က JSON မဟုတ်ဘဲ plain text ပြန်ရင်
        return {"status": resp.status_code, "body": resp.text}


async def turn_off():
    if not hardware_state.is_light_on:
        return {"message": "Light is already off"}
    hardware_state.is_light_on = False
    resp = await client.get(f"{env.SERVER_URL}/turnOff")
    try:
        return resp.json()
    except ValueError:
        # target device က JSON မဟုတ်ဘဲ plain text ပြန်ရင်
        return {"status": resp.status_code, "body": resp.text}


async def open_fence():
    if hardware_state.is_fence_open:
        return {"message": "Fence is already open"}
    hardware_state.is_fence_open = True
    resp = await client.get(f"{env.SERVER_URL}/fence/on")

    try:
        return resp.json()
    except ValueError:
        # target device က JSON မဟုတ်ဘဲ plain text ပြန်ရင်
        return {"status": resp.status_code, "body": resp.text}


async def close_fence():
    if not hardware_state.is_fence_open:
        return {"message": "Fence is already closed"}
    hardware_state.is_fence_open = False
    resp = await client.get(f"{env.SERVER_URL}/fence/off")
    try:
        return resp.json()
    except ValueError:
        # target device က JSON မဟုတ်ဘဲ plain text ပြန်ရင်
        return {"status": resp.status_code, "body": resp.text}


async def open_door():
    if hardware_state.is_door_open:
        return {"message": "Door is already open"}
    hardware_state.is_door_open = True
    resp = await client.get(f"{env.SERVER_URL}/door/on")
    try:
        return resp.json()
    except ValueError:
        # target device က JSON မဟုတ်ဘဲ plain text ပြန်ရင်
        return {"status": resp.status_code, "body": resp.text}


async def close_door():
    if not hardware_state.is_door_open:
        return {"message": "Door is already closed"}
    hardware_state.is_door_open = False
    resp = await client.get(f"{env.SERVER_URL}/door/off")
    try:
        return resp.json()
    except ValueError:
        # target device က JSON မဟုတ်ဘဲ plain text ပြန်ရင်
        return {"status": resp.status_code, "body": resp.text}
