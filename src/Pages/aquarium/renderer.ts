import { vertex, fragment } from './water';

type Point = [x: number, y: number, shade: number];
type Project = (u: number, v: number) => Point;
type Crop = readonly [left: number, top: number, width: number, height: number];

export interface Renderer {
  frame(width: number, height: number, time: number, shadowX: number, shadowY: number, size: number): void;
  mesh(image: HTMLImageElement, crop: Crop, haze: number, columns: number, rows: number, project: Project): void;
  particles(data: Float32Array): void;
  dispose(): void;
}

export function createProgram(gl: WebGL2RenderingContext, vertex: string, fragment: string) {
  const program = gl.createProgram()!;
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader) || 'Shader error');
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program) || 'Link error');
  return program;
}

export function createRenderer(canvas: HTMLCanvasElement, gl: WebGL2RenderingContext | null): Renderer {
  if (!gl) return canvasRenderer(canvas);

  const program = createProgram(gl, vertex, fragment);
  gl.useProgram(program);
  const viewport = gl.getUniformLocation(program, 'viewport');
  const scale = gl.getUniformLocation(program, 'scale');
  const clock = gl.getUniformLocation(program, 'time');
  const shadow = gl.getUniformLocation(program, 'shadow');
  const fog = gl.getUniformLocation(program, 'haze');
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  // Interleave screen position, texture coordinates and illumination.
  const stride = 5;
  let data = new Float32Array(0);
  for (const [name, size, offset] of [['position', 2, 0], ['uv', 2, 2], ['shade', 1, 4]] as const) {
    const index = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(index);
    gl.vertexAttribPointer(index, size, gl.FLOAT, false, stride * 4, offset * 4);
  }
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  const textures = new Map<HTMLImageElement, WebGLTexture>();

  return {
    frame(width, height, time, shadowX, shadowY, size) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(viewport, width, height);
      gl.uniform1f(scale, canvas.width / width);
      gl.uniform1f(clock, time);
      gl.uniform3f(shadow, shadowX, shadowY, size);
    },
    mesh(image, [left, top, w, h], haze, columns, rows, project) {
      const texture = textures.get(image);
      if (texture) {
        gl.bindTexture(gl.TEXTURE_2D, texture);
      } else {
        const next = gl.createTexture()!;
        textures.set(image, next);
        gl.bindTexture(gl.TEXTURE_2D, next);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
        gl.generateMipmap(gl.TEXTURE_2D);
      }
      // Reverse alternate rows. The last vertex of one strip then coincides
      // with the first of the next, so the whole mesh uses one draw call.
      const count = 2 * (columns + 1) * rows;
      if (data.length < count * stride) data = new Float32Array(count * stride);
      let i = 0;
      for (let row = 0; row < rows; row++) {
        for (let col = 0; col <= columns; col++) {
          const u = (row % 2 ? columns - col : col) / columns;
          for (let edge = 0; edge <= 1; edge++) {
            const v = (row + edge) / rows;
            const [x, y, shade] = project(u, v);
            data[i++] = x;
            data[i++] = y;
            data[i++] = left + w * u;
            data[i++] = top + h * v;
            data[i++] = shade;
          }
        }
      }
      gl.uniform1f(fog, haze);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STREAM_DRAW, 0, i);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, count);
    },
    particles(points) {
      gl.uniform1f(fog, -2);
      gl.bufferData(gl.ARRAY_BUFFER, points, gl.STREAM_DRAW);
      gl.drawArrays(gl.POINTS, 0, points.length / stride);
    },
    dispose() {
      textures.forEach(texture => gl.deleteTexture(texture));
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    },
  };
}

// On browsers without WebGL2, approximate each part by its projected corners.
function canvasRenderer(canvas: HTMLCanvasElement): Renderer {
  const ctx = canvas.getContext('2d')!;
  return {
    frame(width, height) {
      ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
      ctx.imageSmoothingQuality = 'high';
    },
    mesh(image, [left, top, w, h], haze, columns, rows, project) {
      const [x, y] = project(0, 0);
      const [right, ry] = project(1, 0);
      const [bx, bottom] = project(0, 1);
      ctx.save();
      ctx.globalAlpha = Math.min(1, 1 - haze * .7);
      ctx.transform(right - x, ry - y, bx - x, bottom - y, x, y);
      ctx.drawImage(image, left * image.width, top * image.height, w * image.width, h * image.height, 0, 0, 1, 1);
      ctx.restore();
    },
    particles(points) {
      ctx.fillStyle = '#cefaff';
      for (let i = 0; i < points.length; i += 5) {
        ctx.globalAlpha = points[i + 4] * .55;
        ctx.beginPath();
        ctx.arc(points[i], points[i + 1], points[i + 2] * .26, 0, 2 * Math.PI);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    },
    dispose() {},
  };
}
