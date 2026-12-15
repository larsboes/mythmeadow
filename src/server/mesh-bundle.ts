import type { Plugin } from "vite";
import { deltaPrefix, differenceMesh } from "../mesh-delta";

/** Apply a reversible byte filter before HTTP compression. Leave URLs and the source exports intact. */
export function meshBundle(): Plugin {
    return {
        name: "mythmeadow:mesh-deltas",
        enforce: "post",
        transform(code, id) {
            if (!id.includes("/art/characters/meshes/") || !id.endsWith(".ts")) return;
            const declaration = this.parse(code).body.find(node => node.type === "ExportDefaultDeclaration");
            if (!declaration) throw new Error(`Missing mesh export in ${id}`);
            const mesh = declaration.declaration;
            const values = mesh.type === "ObjectExpression"
                ? mesh.properties.map(property => property.type === "Property" ? property.value : property)
                : [mesh];
            const chunks = [];
            let offset = 0;
            for (const value of values) {
                if (value.type !== "Literal" || typeof value.value !== "string") {
                    throw new Error(`Expected a base64 mesh literal in ${id}`);
                }
                const bytes = Buffer.from(value.value, "base64");
                differenceMesh(bytes);
                chunks.push(code.slice(offset, value.start), JSON.stringify(deltaPrefix + bytes.toString("base64")));
                offset = value.end;
            }
            return { code: chunks.join("") + code.slice(offset), map: null };
        },
    };
}
