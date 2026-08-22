
from dataclasses import dataclass


@dataclass
class ControlCenterState:
  
  is_door_open = False
  
  is_fence_open = False
  
  is_light_on = False
  
  
hardware_state = ControlCenterState()