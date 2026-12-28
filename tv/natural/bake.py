"""Bake synchronized dawn, sunset and near-shore motion from the fixed landscape."""
from pathlib import Path
import sys

import numpy as np
from PIL import Image

OUT = Path(sys.argv[1])
source = Image.open(OUT / "day.jpg").convert("RGB")
rgb = np.asarray(source, dtype=np.float32) / 255
height, width = rgb.shape[:2]
x, y = np.meshgrid(np.arange(width) / width, np.arange(height) / height)
luma = rgb @ np.array([.213, .715, .072], dtype=np.float32)

def smooth(lo, hi, value):
    q = np.clip((value-lo) / (hi-lo), 0, 1)
    return q*q*(3-2*q)

# Preserve the original alignment and texture.  Use color, vertical position and
# local brightness to separate sky, snow, the exposed waterfront and shadows.
horizon = np.interp(x, [0,.14,.24,.37,.46,.54,.65,.76,.87,1],
                        [.40,.335,.38,.291,.37,.36,.40,.35,.29,.39])
sky_blue = smooth(.035,.27,rgb[:,:,2]-rgb[:,:,0])
sky = (1-smooth(horizon-.008,horizon+.043,y)) * smooth(.36,.66,sky_blue)
snow = np.exp(-((x-.367)/.128)**2-((y-.358)/.105)**2)*smooth(.57,.92,luma)*(1.-sky)
land = smooth(.30,.43,y)*(1-smooth(.46,.56,y))*(1-.84*sky)
detail = np.gradient(luma,axis=1)

def relight(name, from_left):
    side = x if from_left else 1-x
    sun_face = smooth(.12,.80,luma)*(.80+.20*np.tanh(detail*(19 if from_left else -19)))
    overhead = np.clip(1-1.8*y,0,1)
    warm = np.exp(-(((side-.16)/.53)**2+((y-.42)/.29)**2))
    cold_tone = np.array([.63,.76,.92] if from_left else [.80,.84,1.0])
    hot_tone = np.array([1.0,.52,.32] if from_left else [1.,.57,.29])
    colored_sky = rgb*cold_tone
    horizon_glow = smooth(.13,.40,y)*np.exp(-((side-.19)/.67)**2)
    warm_sky = np.array([.89,.48,.30] if from_left else [.98,.57,.30])
    sky_mix = (horizon_glow*(.36 if from_left else .58))[:,:,None]
    colored_sky = colored_sky*(1-sky_mix)+warm_sky*sky_mix
    lit_land = rgb*np.array([.78,.86,1.0] if from_left else [.89,.89,.94])
    lit_land += (warm*(land*.32*sun_face+snow*.31))[:,:,None]*hot_tone
    out = rgb.copy()
    active_land = np.clip(land+snow,0,1)
    out = out*(1-active_land[:,:,None])+lit_land*active_land[:,:,None]
    out = out*(1-sky[:,:,None])+colored_sky*sky[:,:,None]
    Image.fromarray(np.uint8(np.clip(out,0,1)*255)).save(OUT / name,"WEBP",quality=82,method=6)

relight("dawn-light.webp",True)
relight("gold-light.webp",False)

# Finite volume 1D nonlinear shallow-water solver with hydrostatic reconstruction.
# Three alongshore variants share a periodic offshore swell. Each encodes depth,
# foam accumulated through shoreward convergence, and sand wetness.
cells = 160
atlas_x = 64
period = 24
frames = 192
dt = period/(frames*20)
dx = .26
grav = 9.81
distance = (np.arange(cells)+.5)*dx-30
sample = np.linspace(-24.0,9.0,atlas_x)
banks = []
for variant in range(3):
    bed = (.045 + .006*variant)*distance + .055*np.exp(-((distance+9)/3.6)**2)
    h = np.maximum(0,-bed)
    q = np.zeros_like(h)
    foam = np.zeros_like(h)
    wet = np.zeros_like(h)
    rows = []
    for step in range(frames*20*3):
        time = step*dt
        theta = time*2*np.pi/period
        incoming = (.20*np.sin(4*theta+.49*variant) + .12*np.sin(3*theta+.42) +
                    .065*np.sin(7*theta+1.46+.14*variant))
        h[0] = max(.03,incoming-bed[0])
        q[0] = incoming*np.sqrt(grav*h[0])
        h[-1] = q[-1] = 0
        vel = np.divide(q,h,out=np.zeros_like(h),where=h>.007).clip(-3.6,3.6)
        crest = np.maximum(bed[:-1],bed[1:])
        left = np.maximum(0,h[:-1]+bed[:-1]-crest)
        right = np.maximum(0,h[1:]+bed[1:]-crest)
        ql,qr = left*vel[:-1],right*vel[1:]
        speed = np.maximum(abs(vel[:-1])+np.sqrt(grav*left),abs(vel[1:])+np.sqrt(grav*right))
        flux_h = .5*(ql+qr-speed*(right-left))
        flux_q = .5*(ql*vel[:-1]+qr*vel[1:]+.5*grav*(left**2+right**2)-speed*(qr-ql))
        flux_l = flux_q+.5*grav*(h[:-1]**2-left**2)
        flux_r = flux_q+.5*grav*(h[1:]**2-right**2)
        h[1:-1] = np.maximum(0,h[1:-1]-dt/dx*(flux_h[1:]-flux_h[:-1]))
        q[1:-1] -= dt/dx*(flux_l[1:]-flux_r[:-1])
        q *= np.exp(-dt*(.085+.095/(h+.08)))
        q = np.where(h>.006,np.clip(q,-3*h,3*h),0)
        compression = np.maximum(0,-np.gradient(vel,dx))
        impact = compression*smooth(.07,.65,vel)*smooth(.03,.24,h)*(1-smooth(.4,.94,h))
        upstream = distance-vel*dt
        foam = np.clip(np.interp(upstream,distance,foam)*np.exp(-dt*.8)+dt*impact*3.8,0,1)
        wet = np.maximum(wet*np.exp(-dt*.31),smooth(.008,.085,h))
        if step>=frames*40 and step%20==0:
            cover=smooth(.009,.085,h)
            rows.append(np.stack([np.interp(sample,distance,channel) for channel in
              [cover,foam,wet]],axis=-1))
    banks.append(np.array(rows))

atlas=np.uint8(np.clip(np.concatenate(banks,axis=0),0,1)*255+.5)
Image.fromarray(atlas,"RGB").save(OUT/"shore-motion.png",optimize=True)
for index,bank in enumerate(banks):
    print(index,bank.shape,round(float(bank[:,sample>0,0].max()),3),
          round(float(bank[:,:,1].max()),3),round(float(bank[:,sample>0,2].max()),3))
