import type { TerrainBand, TexelRect } from "./terrain-coverage";

/** Part of a district texture: draw `core`, sampled from a texture holding the `source` texels. */
export type TerrainPiece = { texture: WebGLTexture; core: TexelRect; source: TexelRect };

export function pieceBytes({ source }: TerrainPiece) {
    return (source.right - source.left) * (source.bottom - source.top) * 4;
}

/** Linear filtering and edge clamping for the texture bound to TEXTURE_2D. */
export function terrainTextureParameters(gl: WebGL2RenderingContext) {
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
}

/**
 * Copy each band of a district texture into a texture of its own, on the GPU and without a readback.
 * Returns undefined and leaves the source untouched if the copy fails.
 */
export function copyTerrainBands(gl: WebGL2RenderingContext, framebuffer: WebGLFramebuffer,
    texture: WebGLTexture, bands: readonly TerrainBand[]): TerrainPiece[] | undefined {
    const pieces: TerrainPiece[] = [];
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    try {
        if (gl.checkFramebufferStatus(gl.READ_FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) return undefined;
        gl.activeTexture(gl.TEXTURE0);
        for (const { core, source } of bands) {
            const piece = gl.createTexture();
            if (!piece) break;
            pieces.push({ texture: piece, core, source });
            gl.bindTexture(gl.TEXTURE_2D, piece);
            terrainTextureParameters(gl);
            const width = source.right - source.left, height = source.bottom - source.top;
            gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, width, height);
            gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, source.left, source.top, width, height);
        }
        if (pieces.length === bands.length && gl.getError() === gl.NO_ERROR) return pieces;
        for (const { texture: piece } of pieces) gl.deleteTexture(piece);
        return undefined;
    } finally {
        gl.framebufferTexture2D(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, null, 0);
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    }
}
