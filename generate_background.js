/**
 * Generate a full-screen 1920x1080 background from the original 396x224 volcano.webp image.
 * Maintains the original style, composition, and prevents stretching/distortion.
 * Ensures NO black pixels - fully fills the canvas with seamless edge extension.
 */

let sharp;

async function generateBackground() {
    const inputPath = 'assets/volcano.webp';
    const outputPath = 'assets/volcano_1920x1080.webp';
    
    console.log(`Loading image from ${inputPath}...`);
    
    // Load original image and ensure it's RGB (no transparency)
    const originalImage = sharp(inputPath);
    const metadata = await originalImage.metadata();
    console.log(`Original size: ${metadata.width}x${metadata.height}`);
    console.log(`Target size: 1920x1080`);
    
    // Calculate aspect ratios
    const originalAspect = metadata.width / metadata.height;
    
    // Scale to fit height (maintain aspect ratio) - this ensures no vertical stretching
    const scaledHeight = 1080;
    const scaledWidth = Math.round(scaledHeight * originalAspect);
    
    console.log(`Scaled size (maintaining aspect): ${scaledWidth}x${scaledHeight}`);
    
    // Scale the image proportionally using high-quality resampling
    // Ensure RGB mode (no alpha channel that could cause issues)
    const scaledImageBuffer = await originalImage
        .resize(scaledWidth, scaledHeight, {
            kernel: sharp.kernel.lanczos3, // High-quality resampling for crisp details
            fit: 'fill'
        })
        .removeAlpha() // Remove alpha channel if present
        .toBuffer();
    
    // If scaled width is less than target, extend the sides seamlessly
    if (scaledWidth < 1920) {
        const extendAmount = 1920 - scaledWidth;
        const leftExtend = Math.floor(extendAmount / 2);
        const rightExtend = Math.ceil(extendAmount / 2);
        
        console.log(`Extending sides: ${leftExtend}px left, ${rightExtend}px right`);
        
        // Get the outermost edge pixels for seamless extension
        const edgeWidth = Math.max(20, Math.min(100, Math.floor(extendAmount * 2)));
        
        // Get left edge (wider strip for better seamless extension)
        const leftEdgeBuffer = await sharp(scaledImageBuffer)
            .extract({ left: 0, top: 0, width: edgeWidth, height: scaledHeight })
            .toBuffer();
        
        // Get right edge
        const rightEdgeBuffer = await sharp(scaledImageBuffer)
            .extract({ 
                left: scaledWidth - edgeWidth, 
                top: 0, 
                width: edgeWidth, 
                height: scaledHeight 
            })
            .toBuffer();
        
        // Get the leftmost and rightmost pixel columns to use as fill color
        const leftmostCol = await sharp(scaledImageBuffer)
            .extract({ left: 0, top: 0, width: 1, height: scaledHeight })
            .raw()
            .toBuffer();
        
        // Calculate average color from leftmost column
        let r = 0, g = 0, b = 0;
        for (let i = 0; i < leftmostCol.length; i += 3) {
            r += leftmostCol[i] || 0;
            g += leftmostCol[i + 1] || 0;
            b += leftmostCol[i + 2] || 0;
        }
        const pixelCount = Math.max(1, leftmostCol.length / 3);
        r = Math.round(r / pixelCount);
        g = Math.round(g / pixelCount);
        b = Math.round(b / pixelCount);
        
        console.log(`Using edge color as background: rgb(${r}, ${g}, ${b})`);
        
        // Build composite operations
        const composites = [];
        
        // Left extension - repeat the left edge strip seamlessly
        let leftX = 0;
        while (leftX < leftExtend) {
            const remaining = leftExtend - leftX;
            const useWidth = Math.min(edgeWidth, remaining);
            const extractLeft = edgeWidth - useWidth; // Start from right side of edge strip for seamless tiling
            
            const slice = await sharp(leftEdgeBuffer)
                .extract({ 
                    left: extractLeft, 
                    top: 0, 
                    width: useWidth, 
                    height: scaledHeight 
                })
                .toBuffer();
            
            composites.push({
                input: slice,
                left: leftX,
                top: 0
            });
            
            leftX += useWidth;
        }
        
        // Center scaled image
        composites.push({
            input: scaledImageBuffer,
            left: leftExtend,
            top: 0
        });
        
        // Right extension - repeat the right edge strip seamlessly
        let rightX = 0;
        while (rightX < rightExtend) {
            const remaining = rightExtend - rightX;
            const useWidth = Math.min(edgeWidth, remaining);
            
            const slice = await sharp(rightEdgeBuffer)
                .extract({ 
                    left: 0, 
                    top: 0, 
                    width: useWidth, 
                    height: scaledHeight 
                })
                .toBuffer();
            
            composites.push({
                input: slice,
                left: leftExtend + scaledWidth + rightX,
                top: 0
            });
            
            rightX += useWidth;
        }
        
        // Create the final extended image with edge color background (no black!)
        await sharp({
            create: {
                width: 1920,
                height: 1080,
                channels: 3,
                background: { r: r, g: g, b: b }
            }
        })
        .composite(composites)
        .webp({ quality: 95, effort: 6 })
        .toFile(outputPath);
        
    } else if (scaledWidth > 1920) {
        // If scaled width is greater, crop from center to maintain composition
        const cropLeft = Math.floor((scaledWidth - 1920) / 2);
        console.log(`Cropping from center: ${cropLeft}px from left`);
        
        await sharp(scaledImageBuffer)
            .extract({ 
                left: cropLeft, 
                top: 0, 
                width: 1920, 
                height: 1080 
            })
            .webp({ quality: 95, effort: 6 })
            .toFile(outputPath);
    } else {
        // Perfect fit
        await sharp(scaledImageBuffer)
            .webp({ quality: 95, effort: 6 })
            .toFile(outputPath);
    }
    
    console.log(`✓ Successfully created ${outputPath}`);
    
    // Verify output
    const outputMetadata = await sharp(outputPath).metadata();
    console.log(`  Final size: ${outputMetadata.width}x${outputMetadata.height}`);
}

// Check if sharp is available and run
async function main() {
    try {
        sharp = require('sharp');
        await generateBackground();
    } catch (e) {
        console.error('Error loading sharp:', e.message);
        console.error('Please ensure sharp is installed: npm install sharp');
        process.exit(1);
    }
}

main().catch(err => {
    console.error('Error:', err);
    process.exit(1);
});
