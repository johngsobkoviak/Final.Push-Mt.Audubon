import { mtAudubon_20Chunks, TILE, CHUNK_W, CHUNK_H, CHUNK_PX_H, CHUNK_PX_W } from './level.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const bannerEl = document.getElementById('banner');
const overlayEl = document.getElementById('overlay');
const overlayTitleEl = document.getElementById('overlayTitle');
const tryAgainBtn = document.getElementById('tryAgain');

const dpadEl = document.getElementById('dpad');
const jumpBtn = document.getElementById('jumpBtn');

const ASSETS = {
  talus: new Image(),
};
ASSETS.talus.src = './assets/talus.png';

// ---------- Utility ----------
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sign = (v) => (v < 0 ? -1 : v > 0 ? 1 : 0);

function showBanner(text, isFinal=false){
  bannerEl.classList.remove('hidden');
  bannerEl.classList.remove('normal','final');
  bannerEl.classList.add(isFinal ? 'final' : 'normal');
  bannerEl.textContent = text;
  bannerEl.classList.add('show');
  setTimeout(() => bannerEl.classList.remove('show'), 2000);
  setTimeout(() => bannerEl.classList.add('hidden'), 2300);
}

// ---------- Touch input ----------
const input = {
  left:false, right:false, up:false, down:false,
  jump:false, jumpPressed:false, jumpReleased:false,
};

function resetJumpEdges(){
  input.jumpPressed = false;
  input.jumpReleased = false;
}

let dpadTouchId = null;
let dpadCenter = {x:0,y:0};

function updateDpadCenter(){
  const r = dpadEl.getBoundingClientRect();
  dpadCenter.x = r.left + r.width/2;
  dpadCenter.y = r.top + r.height/2;
}
window.addEventListener('resize', updateDpadCenter);
setTimeout(updateDpadCenter, 50);

function setDpadFromPoint(px, py){
  const dx = px - dpadCenter.x;
  const dy = py - dpadCenter.y;
  const dead = 14; // pixels
  input.left = dx < -dead;
  input.right = dx > dead;
  input.up = dy < -dead;
  input.down = dy > dead;
}

dpadEl.addEventListener('pointerdown', (e)=>{
  e.preventDefault();
  dpadEl.setPointerCapture(e.pointerId);
  dpadTouchId = e.pointerId;
  updateDpadCenter();
  setDpadFromPoint(e.clientX, e.clientY);
});
dpadEl.addEventListener('pointermove', (e)=>{
  if (dpadTouchId !== e.pointerId) return;
  e.preventDefault();
  setDpadFromPoint(e.clientX, e.clientY);
});
dpadEl.addEventListener('pointerup', (e)=>{
  if (dpadTouchId !== e.pointerId) return;
  e.preventDefault();
  dpadTouchId = null;
  input.left=input.right=input.up=input.down=false;
});
dpadEl.addEventListener('pointercancel', ()=>{
  dpadTouchId = null;
  input.left=input.right=input.up=input.down=false;
});

jumpBtn.addEventListener('pointerdown', (e)=>{
  e.preventDefault();
  if (!input.jump){
    input.jump = true;
    input.jumpPressed = true;
  }
});
jumpBtn.addEventListener('pointerup', (e)=>{
  e.preventDefault();
  input.jump = false;
  input.jumpReleased = true;
});
jumpBtn.addEventListener('pointercancel', ()=>{
  input.jump = false;
  input.jumpReleased = true;
});

// Keyboard (desktop testing)
window.addEventListener('keydown', (e)=>{
  if (e.repeat) return;
  if (e.key === 'ArrowLeft' || e.key === 'a') input.left = true;
  if (e.key === 'ArrowRight' || e.key === 'd') input.right = true;
  if (e.key === 'ArrowUp' || e.key === 'w') input.up = true;
  if (e.key === 'ArrowDown' || e.key === 's') input.down = true;
  if (e.key === ' ' || e.key === 'k' || e.key === 'ArrowZ'){
    if (!input.jump){
      input.jump = true;
      input.jumpPressed = true;
    }
  }
});
window.addEventListener('keyup', (e)=>{
  if (e.key === 'ArrowLeft' || e.key === 'a') input.left = false;
  if (e.key === 'ArrowRight' || e.key === 'd') input.right = false;
  if (e.key === 'ArrowUp' || e.key === 'w') input.up = false;
  if (e.key === 'ArrowDown' || e.key === 's') input.down = false;
  if (e.key === ' ' || e.key === 'k' || e.key === 'ArrowZ'){
    input.jump = false;
    input.jumpReleased = true;
  }
});

// ---------- World build ----------
const chunks = mtAudubon_20Chunks.chunks;
const WORLD_W_TILES = CHUNK_W;
const WORLD_H_TILES = CHUNK_H * chunks.length;
const WORLD_W = WORLD_W_TILES * TILE;
const WORLD_H = WORLD_H_TILES * TILE;

function getTile(tx, ty){
  if (tx < 0 || tx >= WORLD_W_TILES || ty < 0 || ty >= WORLD_H_TILES) return '.';
  const chunkIndex = Math.floor(ty / CHUNK_H);
  const inChunkY = ty % CHUNK_H;
  const row = chunks[chunkIndex].grid[inChunkY];
  return row[tx] || '.';
}
function isSolidTile(ch){
  return ch === '#' || ch === 'S';
}
function isOneWayTile(ch){
  return ch === '-';
}
function isClimbableTile(ch){
  return ch === 'H';
}
function findSpawn(){
  for (let ci=0; ci<chunks.length; ci++){
    const g = chunks[ci].grid;
    for (let y=0; y<g.length; y++){
      const x = g[y].indexOf('P');
      if (x !== -1){
        return { x: x*TILE + TILE/2, y: (ci*CHUNK_H + y)*TILE + TILE/2 };
      }
    }
  }
  return { x: TILE*2, y: WORLD_H - TILE*3 };
}
function findExit(){
  for (let ci=chunks.length-1; ci>=0; ci--){
    const g = chunks[ci].grid;
    for (let y=0; y<g.length; y++){
      const x = g[y].indexOf('E');
      if (x !== -1){
        return { x: x*TILE + TILE/2, y: (ci*CHUNK_H + y)*TILE + TILE/2 };
      }
    }
  }
  return null;
}

// ---------- Entities ----------
class Player {
  constructor(x,y){
    this.x = x; this.y = y;
    this.w = 12; this.h = 14; // hitbox in pixels
    this.vx = 0; this.vy = 0;
    this.onGround = false;
    this.onWall = 0; // -1 left, +1 right
    this.canDouble = true;
    this.climbing = false;
    this.facing = 1;
    this.spawn = {x,y};
  }
  resetToSpawn(){
    this.x = this.spawn.x;
    this.y = this.spawn.y;
    this.vx = 0; this.vy = 0;
    this.onGround = false;
    this.onWall = 0;
    this.canDouble = true;
    this.climbing = false;
  }
}

class Projectile {
  constructor(x,y,vx,vy,life=3){
    this.x=x; this.y=y;
    this.vx=vx; this.vy=vy;
    this.r=4;
    this.life=life;
    this.dead=false;
    this.kind="projectile";
  }
  update(dt){
    this.life -= dt;
    if (this.life <= 0) this.dead = true;
    this.x += this.vx*dt;
    this.y += this.vy*dt;
    // collide with solid tiles
    const tx = Math.floor(this.x / TILE);
    const ty = Math.floor(this.y / TILE);
    if (isSolidTile(getTile(tx,ty))) this.dead = true;
  }
}

class Enemy {
  constructor(type, x, y, meta){
    this.type = type;
    this.x = x; this.y = y;
    this.vx = 0; this.vy = 0;
    this.w = 14; this.h = 14;
    this.t = 0;
    this.meta = meta || {};
    this.dead = false;
    this.dir = 1;
    this.home = {x,y};
    this.cool = 0;
  }
}

// Convert tile positions to world px centers
function tileToWorldCenter(ci, tx, ty){
  const wy = (ci*CHUNK_H + ty) * TILE + TILE/2;
  const wx = tx * TILE + TILE/2;
  return {x:wx, y:wy};
}

function buildEnemies(){
  const list = [];
  for (let ci=0; ci<chunks.length; ci++){
    for (const e of chunks[ci].enemies){
      const p = tileToWorldCenter(ci, e.pos.x, e.pos.y);
      list.push(new Enemy(e.type, p.x, p.y, {behavior:e.behavior, chunk:ci}));
    }
  }
  return list;
}

// ---------- Game state ----------
let player = null;
let enemies = [];
let projectiles = [];
let cameraY = 0;
let lastPhase = "";
let dead = false;

const exitPos = findExit();

function resetGame(){
  const sp = findSpawn();
  player = new Player(sp.x, sp.y);
  enemies = buildEnemies();
  projectiles = [];
  dead = false;
  overlayEl.classList.add('hidden');
  overlayTitleEl.textContent = "You have been conquered by the mountain!";
  // Camera shows one chunk height at a time; keep player on screen
  cameraY = clamp(player.y - CHUNK_PX_H*0.65, 0, WORLD_H - CHUNK_PX_H);
  lastPhase = "";
  updatePhaseBanner(true);
}

tryAgainBtn.addEventListener('click', resetGame);

// ---------- Physics / collisions ----------
function aabb(ax,ay,aw,ah, bx,by,bw,bh){
  return ax < bx+bw && ax+aw > bx && ay < by+bh && ay+ah > by;
}

function resolveTileCollisions(ent, oneWay=true){
  // axis-separated resolution for AABB vs tiles
  const halfW = ent.w/2, halfH = ent.h/2;

  // Horizontal
  let newX = ent.x + ent.vx;
  let left = newX - halfW, right = newX + halfW;
  let top = ent.y - halfH, bottom = ent.y + halfH - 1e-6;

  const minTx = Math.floor(left / TILE);
  const maxTx = Math.floor(right / TILE);
  const minTy = Math.floor(top / TILE);
  const maxTy = Math.floor(bottom / TILE);

  ent.onWall = 0;
  for (let ty=minTy; ty<=maxTy; ty++){
    for (let tx=minTx; tx<=maxTx; tx++){
      const ch = getTile(tx,ty);
      if (!isSolidTile(ch)) continue;
      const tileX = tx*TILE, tileY = ty*TILE;
      const tileW = TILE, tileH = TILE;
      if (aabb(left, top, ent.w, ent.h, tileX, tileY, tileW, tileH)){
        if (ent.vx > 0){
          newX = tileX - halfW;
          ent.onWall = 1;
        } else if (ent.vx < 0){
          newX = tileX + tileW + halfW;
          ent.onWall = -1;
        }
        ent.vx = 0;
        left = newX - halfW; right = newX + halfW;
      }
    }
  }
  ent.x = newX;

  // Vertical
  let newY = ent.y + ent.vy;
  left = ent.x - halfW; right = ent.x + halfW;
  top = newY - halfH; bottom = newY + halfH;

  const minTx2 = Math.floor(left / TILE);
  const maxTx2 = Math.floor(right / TILE);
  const minTy2 = Math.floor(top / TILE);
  const maxTy2 = Math.floor(bottom / TILE);

  ent.onGround = false;
  for (let ty=minTy2; ty<=maxTy2; ty++){
    for (let tx=minTx2; tx<=maxTx2; tx++){
      const ch = getTile(tx,ty);
      const tileX = tx*TILE, tileY = ty*TILE;
      const tileW = TILE, tileH = TILE;

      const solid = isSolidTile(ch);
      const ow = oneWay && isOneWayTile(ch);

      if (!solid && !ow) continue;

      if (aabb(left, top, ent.w, ent.h, tileX, tileY, tileW, tileH)){
        if (ow){
          // only collide when falling onto it from above
          const platformTop = tileY;
          const prevBottom = (ent.y + halfH);
          if (ent.vy > 0 && prevBottom <= platformTop + 2){
            newY = platformTop - halfH;
            ent.vy = 0;
            ent.onGround = true;
          }
          continue;
        }

        if (ent.vy > 0){
          newY = tileY - halfH;
          ent.vy = 0;
          ent.onGround = true;
        } else if (ent.vy < 0){
          newY = tileY + tileH + halfH;
          ent.vy = 0;
        }
        top = newY - halfH; bottom = newY + halfH;
      }
    }
  }
  ent.y = newY;
}

function onClimbable(player){
  const tx = Math.floor(player.x / TILE);
  const ty = Math.floor(player.y / TILE);
  return isClimbableTile(getTile(tx,ty));
}

// ---------- Enemy logic (simple but faithful) ----------
function updateEnemy(e, dt){
  e.t += dt;

  // ground helper
  const speedBase = 28; // px/s
  const chunkPhase = chunks[e.meta.chunk].phase;
  const phaseMult = (chunkPhase === "Grasslands") ? 1.0 :
                    (chunkPhase === "Forests") ? 1.2 :
                    (chunkPhase === "Mountain") ? 1.44 :
                    (chunkPhase === "High Altitude") ? 1.72 : 2.0;

  const dx = player.x - e.x;
  const dy = player.y - e.y;

  // behaviors
  if (e.type === "snake"){
    e.vx = e.dir * speedBase * 0.6 * phaseMult;
    // turn at edges / walls
    const aheadX = e.x + e.dir*(e.w/2 + 2);
    const aheadTx = Math.floor(aheadX / TILE);
    const footTy = Math.floor((e.y + e.h/2 + 1) / TILE);
    const wallTy = Math.floor(e.y / TILE);
    if (!isSolidTile(getTile(aheadTx, footTy)) && !isOneWayTile(getTile(aheadTx, footTy))) e.dir *= -1;
    if (isSolidTile(getTile(aheadTx, wallTy))) e.dir *= -1;
  }
  else if (e.type === "tumbleweed"){
    e.vx = e.dir * speedBase * 0.9 * phaseMult;
    // bounce off walls
    const sideTx = Math.floor((e.x + e.dir*(e.w/2 + 2)) / TILE);
    const midTy = Math.floor(e.y / TILE);
    if (isSolidTile(getTile(sideTx, midTy))) e.dir *= -1;
  }
  else if (e.type === "badger"){
    // idle unless close on same-ish height
    const close = Math.abs(dx) < 90 && Math.abs(dy) < 32;
    const charge = close ? 1 : 0;
    e.vx = (charge ? sign(dx) : 0) * speedBase * 1.35 * phaseMult;
  }
  else if (e.type === "wolf"){
    e.vx = e.dir * speedBase * 1.1 * phaseMult;
    const aheadX = e.x + e.dir*(e.w/2 + 2);
    const aheadTx = Math.floor(aheadX / TILE);
    const footTy = Math.floor((e.y + e.h/2 + 1) / TILE);
    const wallTy = Math.floor(e.y / TILE);
    if (!isSolidTile(getTile(aheadTx, footTy)) && !isOneWayTile(getTile(aheadTx, footTy))) e.dir *= -1;
    if (isSolidTile(getTile(aheadTx, wallTy))) e.dir *= -1;
  }
  else if (e.type === "mountain_lion"){
    e.vx = e.dir * speedBase * 1.35 * phaseMult;
    const aheadX = e.x + e.dir*(e.w/2 + 2);
    const aheadTx = Math.floor(aheadX / TILE);
    const footTy = Math.floor((e.y + e.h/2 + 1) / TILE);
    const wallTy = Math.floor(e.y / TILE);
    if (!isSolidTile(getTile(aheadTx, footTy)) && !isOneWayTile(getTile(aheadTx, footTy))) e.dir *= -1;
    if (isSolidTile(getTile(aheadTx, wallTy))) e.dir *= -1;
  }
  else if (e.type === "bear"){
    e.vx = e.dir * speedBase * 0.65 * phaseMult;
    const aheadX = e.x + e.dir*(e.w/2 + 2);
    const aheadTx = Math.floor(aheadX / TILE);
    const footTy = Math.floor((e.y + e.h/2 + 1) / TILE);
    const wallTy = Math.floor(e.y / TILE);
    if (!isSolidTile(getTile(aheadTx, footTy)) && !isOneWayTile(getTile(aheadTx, footTy))) e.dir *= -1;
    if (isSolidTile(getTile(aheadTx, wallTy))) e.dir *= -1;
  }
  else if (e.type === "owl"){
    // glide horizontally, ignore gravity
    const glide = (e.meta.behavior === "glide_lr") ? 1 : -1;
    e.vx = glide * speedBase * 1.15 * phaseMult;
    // wrap around chunk width
    if (e.x < -20) e.x = WORLD_W + 20;
    if (e.x > WORLD_W + 20) e.x = -20;
    e.vy = 0;
  }
  else if (e.type === "hawk"){
    const fly = (e.meta.behavior === "fly_rl") ? -1 : 1;
    e.vx = fly * speedBase * 1.4 * phaseMult;
    if (e.x < -30) e.x = WORLD_W + 30;
    if (e.x > WORLD_W + 30) e.x = -30;
    e.vy = 0;
  }
  else if (e.type === "marmot_spitter" || e.type === "goat_spitter"){
    e.vx = 0; e.vy = 0;
    e.cool -= dt;
    if (e.cool <= 0){
      e.cool = 1.6 / phaseMult;
      const dir = (e.type === "marmot_spitter") ? -1 : 1;
      projectiles.push(new Projectile(e.x, e.y - 2, dir * 120 * phaseMult, 0, 3));
    }
  }
  else if (e.type === "falling_rock" || e.type === "falling_snow_chunk"){
    e.cool -= dt;
    if (e.cool <= 0){
      e.cool = 2.2 / phaseMult;
      // spawn a falling projectile from its position
      projectiles.push(new Projectile(e.x, e.y, 0, 170 * phaseMult, 3));
    }
    e.vx = 0; e.vy = 0;
  }
  else if (e.type === "wind_gust"){
    // handled as field effect in player update (based on proximity)
    e.vx = 0; e.vy = 0;
  }
  else if (e.type === "sideways_icicle"){
    e.cool -= dt;
    if (e.cool <= 0){
      e.cool = 2.4 / phaseMult;
      projectiles.push(new Projectile(e.x, e.y, -160 * phaseMult, 0, 2.5));
    }
    e.vx = 0; e.vy = 0;
  }
  else if (e.type === "mr_sneeze"){
    // pursuer: maintain a vertical distance below player
    const targetY = player.y + 80;
    e.y += clamp(targetY - e.y, -90*dt, 90*dt);
    // drift toward player horizontally
    e.x += clamp(dx, -80*dt, 80*dt);
    e.cool -= dt;
    if (e.cool <= 0){
      e.cool = 1.4 / phaseMult;
      // snowball horizontally toward player
      const dir = sign(dx) || 1;
      projectiles.push(new Projectile(e.x, e.y - 6, dir * 160 * phaseMult, 0, 2));
    }
    // ice spray push is handled on collision proximity
    e.vx = 0; e.vy = 0;
  }

  // gravity for ground enemies only
  const floating = (e.type === "owl" || e.type === "hawk" || e.type === "marmot_spitter" || e.type === "goat_spitter" ||
                    e.type === "falling_rock" || e.type === "falling_snow_chunk" || e.type === "wind_gust" ||
                    e.type === "sideways_icicle" || e.type === "mr_sneeze");
  if (!floating){
    e.vy += 520 * dt;
  }

  // move and collide for ground-attached enemies
  if (!floating){
    const prevVx = e.vx;
    // integrate
    e.vx *= dt;
    e.vy *= dt;
    resolveTileCollisions(e, true);
    // convert back to px/s (roughly) for next tick
    e.vx = prevVx;
    e.vy = (e.onGround ? 0 : e.vy / dt);
    if (e.onWall !== 0) e.dir *= -1;
  }
}

// ---------- Player update ----------
function applyWindFields(dt){
  for (const e of enemies){
    if (e.type !== "wind_gust") continue;
    const dist = Math.hypot(player.x - e.x, player.y - e.y);
    if (dist > 90) continue;
    const phase = chunks[e.meta.chunk].phase;
    const phaseMult = (phase === "Grasslands") ? 1.0 :
                      (phase === "Forests") ? 1.2 :
                      (phase === "Mountain") ? 1.44 :
                      (phase === "High Altitude") ? 1.72 : 2.0;
    const strong = (e.meta.behavior === "push_right_strong");
    const dir = (e.meta.behavior.includes("left")) ? -1 : 1;
    const force = (strong ? 260 : 170) * phaseMult;
    player.vx += dir * force * dt;
  }
}

function playerJump(){
  const JUMP_V = -260;
  if (player.onGround){
    player.vy = JUMP_V;
    player.onGround = false;
    player.canDouble = true;
  } else if (player.onWall !== 0){
    // wall push: push away and reset double
    player.vy = JUMP_V * 0.95;
    player.vx = -player.onWall * 170;
    player.canDouble = true;
  } else if (player.canDouble){
    player.vy = JUMP_V * 0.95;
    player.canDouble = false;
  }
}

function updatePlayer(dt){
  // climb check
  const canClimb = onClimbable(player);
  if (canClimb && (input.up || input.down)){
    player.climbing = true;
  }
  if (player.climbing && !canClimb){
    player.climbing = false;
  }

  const accel = 900;
  const maxV = 130;

  if (player.climbing){
    player.vx = 0;
    player.vy = 0;
    const climbSpeed = 85;
    if (input.up) player.y -= climbSpeed * dt;
    if (input.down) player.y += climbSpeed * dt;
    if (input.left) player.x -= climbSpeed * 0.7 * dt;
    if (input.right) player.x += climbSpeed * 0.7 * dt;
    // allow jump off ladder
    if (input.jumpPressed){
      player.climbing = false;
      player.vy = -240;
      player.canDouble = true;
    }
  } else {
    // horizontal movement
    const target = (input.left ? -1 : 0) + (input.right ? 1 : 0);
    player.facing = target !== 0 ? target : player.facing;
    player.vx += target * accel * dt;
    // friction
    if (target === 0) player.vx *= Math.pow(0.001, dt);
    player.vx = clamp(player.vx, -maxV, maxV);

    // gravity
    player.vy += 520 * dt;

    // jump
    if (input.jumpPressed){
      playerJump();
    }

    // integrate with collision
    // scale velocities into per-tick deltas for resolver
    const vxPer = player.vx * dt;
    const vyPer = player.vy * dt;
    player.vx = vxPer;
    player.vy = vyPer;
    resolveTileCollisions(player, true);
    // convert back to px/s (approx)
    player.vx = (vxPer / dt);
    player.vy = (vyPer / dt);

    // reset double on ground or wall contact
    if (player.onGround || player.onWall !== 0){
      player.canDouble = true;
    }
  }

  applyWindFields(dt);

  // death if fall below camera view
  if (player.y - cameraY > CHUNK_PX_H + 28){
    die("You have been conquered by the mountain!");
  }

  // summit / exit check
  if (exitPos){
    const dx = Math.abs(player.x - exitPos.x);
    const dy = Math.abs(player.y - exitPos.y);
    if (dx < 10 && dy < 10){
      win();
    }
  }
}

// ---------- Damage / win / death ----------
function knockback(fromX){
  const dir = sign(player.x - fromX) || 1;
  player.vx = dir * 180;
  player.vy = -180;
  player.canDouble = true;
}

function die(msg){
  if (dead) return;
  dead = true;
  overlayTitleEl.textContent = msg;
  overlayEl.classList.remove('hidden');
}

function win(){
  if (dead) return;
  dead = true;
  overlayTitleEl.textContent = "SUMMIT\nAdd that to your resume!";
  overlayEl.classList.remove('hidden');
  tryAgainBtn.textContent = "Exit (Reload)";
  tryAgainBtn.onclick = () => location.reload();
}

// ---------- Phase detection ----------
function currentChunkIndex(){
  return clamp(Math.floor(player.y / CHUNK_PX_H), 0, chunks.length-1);
}
function updatePhaseBanner(force=false){
  const ci = currentChunkIndex();
  const phase = chunks[ci].phase;
  if (force || phase !== lastPhase){
    lastPhase = phase;
    const isFinal = (phase === "Final Approach");
    showBanner(phase, isFinal);
  }
}

// ---------- Rendering ----------
function drawTile(ch, x, y, phase){
  // Simple colored tiles (no external tileset) to keep this self-contained.
  // Grasslands: green/brown, Forests: darker, Mountain: gray, High Alt: icy, Final: icy + darker.
  if (ch === '.') return;

  // base colors by phase
  let fill = "#000";
  if (phase === "Grasslands") fill = (ch === '#') ? "#3a7d3a" : "#6aa84f";
  else if (phase === "Forests") fill = (ch === '#') ? "#2f5d2f" : "#497a49";
  else if (phase === "Mountain") fill = (ch === '#') ? "#5a5f66" : "#707780";
  else if (phase === "High Altitude") fill = "#cfefff";
  else fill = "#bfe8ff";

  if (ch === 'S') fill = (phase === "Grasslands") ? "#8b5a2b" : "#6a4a2a";
  if (ch === '-') fill = "#caa86a";
  if (ch === 'H') fill = (phase === "Forests") ? "#3a7a4a" : "#8fd3a6";
  if (ch === 'E') fill = "#f2d16b";
  if (ch === 'P') fill = "#ffffff";

  ctx.fillStyle = fill;
  ctx.fillRect(x, y, TILE, TILE);

  // add simple outlines for readability
  ctx.strokeStyle = "rgba(0,0,0,0.18)";
  ctx.strokeRect(x+0.5, y+0.5, TILE-1, TILE-1);

  // tiny summit marker on E
  if (ch === 'E'){
    ctx.fillStyle = "rgba(0,0,0,0.55)";
    ctx.fillRect(x+5, y+3, 6, 2);
    ctx.fillRect(x+5, y+5, 2, 7);
  }
}

function drawPlayer(){
  // draw talus sprite centered at player
  const img = ASSETS.talus;
  const dw = 24, dh = 24;
  const sx = 0, sy = 0, sw = img.width || 24, sh = img.height || 24;
  const x = player.x - dw/2;
  const y = player.y - dh/2 - 4;
  ctx.save();
  if (player.facing < 0){
    ctx.translate(x+dw/2, 0);
    ctx.scale(-1, 1);
    ctx.translate(-(x+dw/2), 0);
  }
  if (img.complete && img.naturalWidth > 0){
    ctx.drawImage(img, sx, sy, sw, sh, x, y, dw, dh);
  } else {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(x, y, dw, dh);
  }
  ctx.restore();
}

function drawEnemies(){
  for (const e of enemies){
    if (e.type === "wind_gust"){
      // subtle wind swirl
      ctx.strokeStyle = "rgba(255,255,255,0.35)";
      ctx.beginPath();
      ctx.arc(e.x, e.y, 10, 0, Math.PI*2);
      ctx.stroke();
      continue;
    }
    // simple shapes by type
    ctx.fillStyle = "rgba(0,0,0,0.65)";
    ctx.fillRect(e.x - e.w/2, e.y - e.h/2, e.w, e.h);

    if (e.type === "mr_sneeze"){
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      ctx.fillRect(e.x - 6, e.y - 10, 12, 6);
    }
  }
}

function drawProjectiles(){
  ctx.fillStyle = "rgba(255,255,255,0.9)";
  for (const p of projectiles){
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI*2);
    ctx.fill();
  }
}

function render(){
  ctx.clearRect(0,0,canvas.width,canvas.height);

  // camera clamps
  cameraY = clamp(player.y - CHUNK_PX_H*0.65, 0, WORLD_H - CHUNK_PX_H);

  // Draw visible tiles in current camera window
  const topTy = Math.floor(cameraY / TILE);
  const bottomTy = topTy + CHUNK_H + 1;

  for (let ty=topTy; ty<=bottomTy; ty++){
    const ci = clamp(Math.floor(ty / CHUNK_H), 0, chunks.length-1);
    const phase = chunks[ci].phase;
    const inChunkY = ty % CHUNK_H;
    for (let tx=0; tx<CHUNK_W; tx++){
      const ch = chunks[ci].grid[inChunkY][tx];
      const x = tx*TILE;
      const y = ty*TILE - cameraY;
      drawTile(ch, x, y, phase);
    }
  }

  // Entities
  ctx.save();
  ctx.translate(0, -cameraY);
  drawEnemies();
  drawProjectiles();
  drawPlayer();
  ctx.restore();

  // Debug-ish altitude indicator (tiny)
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.fillRect(6,6,98,18);
  ctx.fillStyle = "rgba(255,255,255,0.9)";
  ctx.font = "10px system-ui";
  const meters = Math.round((WORLD_H - player.y) * 2);
  ctx.fillText(`${chunks[currentChunkIndex()].phase}  |  alt ~${meters}m`, 10, 19);
}

// ---------- Collisions with enemies / projectiles ----------
function handleHits(){
  // projectiles
  for (const p of projectiles){
    if (p.dead) continue;
    const hit = aabb(player.x-player.w/2, player.y-player.h/2, player.w, player.h, p.x-p.r, p.y-p.r, p.r*2, p.r*2);
    if (hit){
      p.dead = true;
      knockback(p.x);
    }
  }

  // enemy contact
  for (const e of enemies){
    if (e.type === "wind_gust" || e.type === "falling_rock" || e.type === "falling_snow_chunk" || e.type === "sideways_icicle") continue;
    const hit = aabb(player.x-player.w/2, player.y-player.h/2, player.w, player.h, e.x-e.w/2, e.y-e.h/2, e.w, e.h);
    if (hit){
      knockback(e.x);
      // Mr. Sneeze close-range spray push
      if (e.type === "mr_sneeze"){
        player.vx += sign(player.x - e.x) * 220;
      }
    }
  }
}

// ---------- Main loop ----------
let lastT = 0;
function loop(t){
  const now = t/1000;
  const dt = clamp(now - lastT, 0, 1/20);
  lastT = now;

  if (!dead){
    // update enemies
    for (const e of enemies) updateEnemy(e, dt);
    // update projectiles
    for (const p of projectiles) p.update(dt);
    projectiles = projectiles.filter(p => !p.dead);

    // update player
    updatePlayer(dt);

    // hits
    handleHits();

    // phase banner
    updatePhaseBanner(false);
  }

  render();
  resetJumpEdges();
  requestAnimationFrame(loop);
}

// Start when assets ready enough
function start(){
  resetGame();
  requestAnimationFrame(loop);
}

ASSETS.talus.onload = start;
ASSETS.talus.onerror = start;
