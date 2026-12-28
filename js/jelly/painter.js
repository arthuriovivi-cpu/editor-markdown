// Melukis jeli dengan WebGL: tiap piksel menembakkan satu sinar ke bentuk yang tersusun dari tabung.
// Kalau WebGL tidak ada atau terlalu lambat, flat.js menggantikannya dengan gambar datar.

const MAX_TUBES = 16;
const MAX_EYES = 3;

const VERTEX = `#version 300 es
in vec2 corner;
out vec2 at;
uniform vec2 reach;
void main() {
  at = corner * reach;
  gl_Position = vec4(corner, 0.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec2 at;
out vec4 ink;

uniform vec4 tubes[${MAX_TUBES * 2}]; // ujung a (xyz, jari-jari), ujung b
uniform int tubeCount;
uniform float blend;
uniform vec4 eyes[${MAX_EYES}];
uniform int eyeCount;
uniform vec3 gaze;
uniform float lids;
uniform mat3 turn;
uniform vec3 colour;
uniform vec3 deep;
uniform vec3 glow;
uniform float pixel;

const float DISTANCE = 9.0; // jarak mata ke jeli
const float DEPTH = 0.9; // jeli tidak pernah lebih tebal dari ini

float softMin(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * k * 0.25;
}

float tube(vec3 p, vec4 a, vec4 b) {
  vec3 along = b.xyz - a.xyz;
  vec3 from = p - a.xyz;
  float far = dot(along, along);
  float t = clamp(dot(from, along) / max(far, 1e-5), 0.0, 1.0);
  // Tabung panjang sedikit menggembung di tengah, jadi kilaunya tidak berupa garis lurus.
  float swell = 0.16 * smoothstep(0.4, 2.0, far) * t * (1.0 - t);
  return length(from - along * t) - mix(a.w, b.w, t) - swell;
}

float body(vec3 p) {
  float d = tube(p, tubes[0], tubes[1]);
  for (int i = 1; i < tubeCount; i++) d = softMin(d, tube(p, tubes[i * 2], tubes[i * 2 + 1]), blend);
  return d;
}

float eyeball(vec3 p) {
  float d = 9.0;
  for (int i = 0; i < eyeCount; i++) d = min(d, length(p - eyes[i].xyz) - eyes[i].w);
  return d;
}

vec3 normalOf(vec3 p) {
  vec2 e = vec2(0.012, -0.012);
  return normalize(
    e.xyy * body(p + e.xyy) + e.yyx * body(p + e.yyx) +
    e.yxy * body(p + e.yxy) + e.xxx * body(p + e.xxx));
}

// Studio kecil: langit-langit terang, jendela besar di kiri atas, lampu panjang redup di kanan.
vec3 studio(vec3 dir) {
  vec3 light = mix(vec3(0.62, 0.66, 0.74), vec3(1.0), smoothstep(-0.2, 1.0, dir.y));
  float ahead = step(0.0, dir.z);
  float window = smoothstep(0.34, 0.2, length(vec2(dir.x + 0.5, (dir.y - 0.6) * 1.25)));
  float lamp = smoothstep(0.12, 0.03, abs(dir.x - 0.8)) * smoothstep(0.6, 0.3, abs(dir.y - 0.1));
  return light + ahead * (window * 5.0 + lamp * 0.7);
}

vec4 jelly(vec3 p, vec3 view, mat3 back) {
  vec3 n = normalOf(p);
  vec3 world = back * n;
  float facing = clamp(dot(n, -view), 0.0, 1.0);

  // Sinar masuk, dibelokkan, lalu keluar lagi di sisi belakang.
  vec3 inside = refract(view, n, 0.74);
  float path = 0.04;
  for (int i = 0; i < 10; i++) path += max(-body(p + inside * path), 0.008);
  vec3 far = -normalOf(p + inside * path);
  vec3 leaving = refract(inside, far, 1.35);
  if (dot(leaving, leaving) < 0.5) leaving = reflect(inside, far);
  vec3 through = mix(colour, deep, clamp(path * 0.9, 0.0, 1.0));
  vec3 clear = min(studio(back * leaving), 1.9) * through;

  // Atasnya pekat, bawahnya menyala: cahaya jendela terkumpul di sisi seberang, seperti permen bening.
  float gathered = clamp(0.52 - world.y * 0.62 + world.x * 0.16 + (facing - 0.6) * 0.1, 0.0, 1.0);
  vec3 cloudy = mix(deep, colour, smoothstep(0.0, 0.55, gathered));
  cloudy = mix(cloudy, glow, smoothstep(0.55, 1.0, gathered) * 0.85);
  float crease = clamp(body(p + n * 0.16) / 0.16, 0.0, 1.0);
  cloudy = mix(cloudy * deep / max(max(deep.r, deep.g), deep.b), cloudy, mix(0.55, 1.0, crease));

  vec3 result = mix(cloudy, clear, 0.26);
  result = mix(result, glow, pow(1.0 - facing, 2.6) * 0.55);

  vec3 bounce = studio(back * reflect(view, n));
  float fresnel = 0.03 + 0.5 * pow(1.0 - facing, 5.0);
  result += min(bounce, 1.2) * fresnel;
  // Jendelanya dekat di kiri, jadi kilaunya memudar ke kanan.
  float near = smoothstep(0.75, -0.55, (back * p).x);
  float shine = dot(max(bounce - 1.05, 0.0), vec3(0.06)) * mix(0.12, 1.0, near);
  result += shine * 3.0;
  float solid = clamp(1.0 - 0.22 * exp(-path * 3.0) + shine * 2.0, 0.0, 1.0);
  return vec4(result, solid);
}

vec3 eye(vec3 p, vec4 ball, vec3 view, mat3 back) {
  vec3 n = normalize(p - ball.xyz);
  vec3 world = back * n;
  float edge = 1.0 - clamp(dot(n, -view), 0.0, 1.0);
  vec3 white = mix(vec3(0.66, 0.7, 0.86), vec3(1.0), smoothstep(-0.9, 0.35, world.y));
  // Putih matanya memantulkan warna badan di sekelilingnya.
  white = mix(white, colour * 0.75 + 0.08, 0.75 * smoothstep(0.55, 1.0, edge));
  white = mix(white * (colour * 0.55 + 0.3), white, smoothstep(0.0, 0.14, body(p + n * 0.03)));
  float pupil = smoothstep(0.715, 0.75, dot(n, gaze));
  vec3 result = mix(white, vec3(0.012, 0.006, 0.05), pupil);
  vec3 look = back * gaze;
  vec3 big = normalize(look + vec3(-0.34, 0.38, 0.1));
  vec3 small = normalize(look + vec3(0.3, -0.26, 0.1));
  result = mix(result, vec3(1.0), smoothstep(0.962, 0.974, dot(world, big)));
  result = mix(result, vec3(1.0), 0.75 * smoothstep(0.988, 0.994, dot(world, small)));
  // Kelopak mata turun dari atas, warnanya sama dengan badannya. Tertutup penuh, tinggal garisnya.
  float line = world.y - mix(1.1, -0.42, min(lids, 1.0));
  float shut = max(smoothstep(-0.03, 0.03, line), smoothstep(0.85, 1.0, lids));
  vec3 lid = colour * (0.55 + 0.5 * smoothstep(-0.4, 1.0, world.y));
  float lash = smoothstep(0.13, 0.07, abs(world.y + 0.3 - world.x * world.x * 0.25));
  lid = mix(lid, deep * 0.22, lash * smoothstep(0.75, 1.0, lids));
  return mix(result, lid, shut);
}

void main() {
  vec3 origin = turn * vec3(0.0, 0.0, DISTANCE);
  vec3 middle = turn * vec3(at, 0.0);
  vec3 view = normalize(middle - origin);
  mat3 back = transpose(turn);
  // Sebagian besar kanvas kosong: sinar yang lewat jauh dari badannya tidak perlu dihitung.
  if (min(body(middle), eyeball(middle)) > DEPTH) { ink = vec4(0.0); return; }

  float t = DISTANCE - DEPTH;
  float nearest = 1.0;
  bool isEye = false;
  vec3 p;
  for (int i = 0; i < 48; i++) {
    vec3 here = origin + view * t;
    float skin = body(here);
    float ball = eyeball(here);
    float d = min(skin, ball);
    if (d < nearest) {
      nearest = d;
      p = here;
      isEye = ball < skin;
    }
    if (d < 0.003) break;
    t += d * 0.9;
    if (t > DISTANCE + DEPTH) break;
  }
  // Sinar yang nyaris menyentuh ikut mewarnai tepinya, jadi pinggirnya halus.
  float cover = 1.0 - smoothstep(0.003, 0.003 + pixel * 1.3, nearest);
  if (cover <= 0.0) { ink = vec4(0.0); return; }

  vec3 shade;
  if (isEye) {
    vec4 ball = eyes[0];
    for (int i = 1; i < eyeCount; i++) {
      if (length(p - eyes[i].xyz) - eyes[i].w < length(p - ball.xyz) - ball.w) ball = eyes[i];
    }
    shade = eye(p, ball, view, back);
  } else {
    vec4 made = jelly(p, view, back);
    shade = made.rgb;
    cover *= made.a;
  }
  ink = vec4(pow(clamp(shade, 0.0, 1.0), vec3(1.0 / 2.2)) * cover, cover);
}`;

const UNIFORMS =
  "reach tubes tubeCount blend eyes eyeCount gaze lids turn colour deep glow pixel".split(" ");

function link(gl) {
  const program = gl.createProgram();
  const sources = [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ];
  for (const [type, source] of sources) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  return program;
}

const pause = (time) => new Promise((resolve) => setTimeout(resolve, time));

/** Tunggu shader selesai disusun. Sebagian perangkat butuh lebih dari sedetik. */
async function linked(gl, program) {
  const parallel = gl.getExtension("KHR_parallel_shader_compile");
  await pause(0);
  while (
    parallel &&
    !gl.isContextLost() &&
    !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)
  ) {
    await pause(30);
  }
  return gl.getProgramParameter(program, gl.LINK_STATUS);
}

/** Siapkan kuas. Hasilnya null kalau perangkatnya tidak mendukung WebGL 2. */
export async function makePainter() {
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2", { antialias: false });
  if (!gl) return null;
  const program = link(gl);
  if (!(await linked(gl, program))) return null;

  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(gl.getAttribLocation(program, "corner"));
  gl.vertexAttribPointer(gl.getAttribLocation(program, "corner"), 2, gl.FLOAT, false, 0, 0);
  const at = Object.fromEntries(
    UNIFORMS.map((name) => [name, gl.getUniformLocation(program, name)]),
  );

  return {
    canvas,
    get lost() {
      return gl.isContextLost();
    },
    /** Lukis satu jeli di pojok kiri atas kanvas. `scale` = piksel untuk satu satuan bentuk. */
    paint(look, width, height, scale) {
      if (canvas.width < width) canvas.width = width;
      if (canvas.height < height) canvas.height = height;
      gl.viewport(0, canvas.height - height, width, height);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(at.reach, width / 2 / scale, height / 2 / scale);
      gl.uniform1f(at.pixel, 1 / scale);
      gl.uniform4fv(at.tubes, look.tubes);
      gl.uniform1i(at.tubeCount, look.tubes.length / 8);
      gl.uniform1f(at.blend, look.blend);
      if (look.eyes.length) gl.uniform4fv(at.eyes, look.eyes);
      gl.uniform1i(at.eyeCount, look.eyes.length / 4);
      gl.uniform3fv(at.gaze, look.gaze);
      gl.uniform1f(at.lids, look.lids);
      gl.uniformMatrix3fv(at.turn, false, look.turn);
      gl.uniform3fv(at.colour, look.colour);
      gl.uniform3fv(at.deep, look.deep);
      gl.uniform3fv(at.glow, look.glow);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
  };
}
