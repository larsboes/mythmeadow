function compile(gl: WebGL2RenderingContext, kind: number, source: string) {
    const shader = gl.createShader(kind);
    if (!shader) throw new Error("Could not allocate a shader.");
    try {
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
            throw new Error(gl.getShaderInfoLog(shader) ?? "Could not compile a shader.");
        }
        return shader;
    } catch (error) {
        gl.deleteShader(shader);
        throw error;
    }
}

/** Compile and link a WebGL2 program, releasing shaders and any failed program. */
export function createProgram(gl: WebGL2RenderingContext, vertex: string, fragment: string) {
    const program = gl.createProgram();
    if (!program) throw new Error("Could not allocate a rendering program.");
    let vs: WebGLShader | undefined;
    let fs: WebGLShader | undefined;
    try {
        vs = compile(gl, gl.VERTEX_SHADER, vertex);
        fs = compile(gl, gl.FRAGMENT_SHADER, fragment);
        gl.attachShader(program, vs);
        gl.attachShader(program, fs);
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
            throw new Error(gl.getProgramInfoLog(program) ?? "Could not link a rendering program.");
        }
        return program;
    } catch (error) {
        gl.deleteProgram(program);
        throw error;
    } finally {
        if (vs) gl.deleteShader(vs);
        if (fs) gl.deleteShader(fs);
    }
}
