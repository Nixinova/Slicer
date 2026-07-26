const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const inputDir = process.argv[2] || './images';
const output = (process.argv[3] || './output') + '.png';

async function main() {
    if (inputDir == '--help' || inputDir == '-h') {
        console.log('Usage: node index.js [inputDir] [outputFile]');
        console.log('Default inputDir: ./images');
        console.log('Default outputFile: ./output');
        return;
    }

    const files = fs.readdirSync(inputDir)
        .filter(f => /\.(png|jpe?g|webp)$/i.test(f))
        .map(f => path.join(inputDir, f));

    if (files.length === 0) {
        throw new Error('No images found');
    }

    const images = await Promise.all(
        files.map(f => sharp(f).ensureAlpha().toBuffer())
    );

    // Use the first image size as the output size
    const meta = await sharp(images[0]).metadata();
    const width = meta.width;
    const height = meta.height;

    const n = images.length;

    // Create each diagonal slice as an overlay
    const overlays = [];

    for (let i = 0; i < n; i++) {
        const start = (i / n) * (width + height);
        const end = ((i + 1) / n) * (width + height);

        const mask = await sharp(Buffer.from(`
            <svg width="${width}" height="${height}">
                <polygon
                    points="${start},0 ${end},0 0,${end} 0,${start}"
                    fill="white"
                />
            </svg>
        `))
            .png()
            .toBuffer();

        const sliced = await sharp(images[i])
            .composite([{
                input: mask,
                blend: 'dest-in'
            }])
            .png()
            .toBuffer();

        overlays.push({
            input: sliced,
            left: 0,
            top: 0
        });
    }

    await sharp({
        create: {
            width,
            height,
            channels: 4,
            background: { r: 0, g: 0, b: 0, alpha: 0 }
        }
    })
        .composite(overlays)
        .png()
        .toFile(output);

    console.log(`Created ${output}`);
}

main().catch(console.error);
