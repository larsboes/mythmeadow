import type { Plugin } from "vite";
import { deltaPrefix, differenceMesh } from "../mesh-delta";

/**
 * Apply a reversible byte filter to illustrated base64 meshes before HTTP compression. Fitted looks
 * keep their mesh in a binary `.mesh` file and pass through. Leave URLs and the source exports intact.
 */
export function meshBundle(): Plugin {
    return {
        name: "mythmeadow:mesh-deltas",
        enforce: "post",
        transform(code, id) {
            if (!id.includes("/art/characters/meshes/") || !id.endsWith(".ts")) return;
            const body = this.parse(code).body;
            const declaration = body.find(node => node.type === "ExportDefaultDeclaration");
            if (!declaration) {
                const fitted = body.some(node => node.type === "ExportNamedDeclaration" &&
                    node.declaration?.type === "VariableDeclaration" &&
                    node.declaration.declarations.some(item => item.id.type === "Identifier" && item.id.name === "meshUrl"));
                if (fitted) return;
                throw new Error(`Missing mesh export in ${id}`);
            }
            const mesh = declaration.declaration;
            if (mesh.type !== "Literal" || typeof mesh.value !== "string") throw new Error(`Expected a base64 mesh literal in ${id}`);
            const bytes = Buffer.from(mesh.value, "base64");
            differenceMesh(bytes);
            return { code: code.slice(0, mesh.start) + JSON.stringify(deltaPrefix + bytes.toString("base64")) + code.slice(mesh.end), map: null };
        },
    };
}
