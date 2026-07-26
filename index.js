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

    // Work out diagonal bounds based on the alpha channel of the first image
    const alpha = await sharp(images[0])
        .ensureAlpha()
        .extractChannel('alpha')
        .raw()
        .toBuffer();

    let minDiag = Infinity;
    let maxDiag = -Infinity;

    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            if (alpha[y * width + x] > 0) {
                const d = x + y;

                if (d < minDiag) minDiag = d;
                if (d > maxDiag) maxDiag = d;
            }
        }
    }

    const n = images.length;

    // Create each diagonal slice as an overlay
    const overlays = [];

    for (let i = 0; i < n; i++) {
        const start = minDiag + (i / n) * (maxDiag - minDiag);
        const end = minDiag + ((i + 1) / n) * (maxDiag - minDiag);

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
