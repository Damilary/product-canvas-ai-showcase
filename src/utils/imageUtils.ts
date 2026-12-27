
import { WatermarkOptions } from '../components/WatermarkEditor/WatermarkEditor';

export const cropBlackBars = (imageUrl: string): Promise<string> => {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (typeof imageUrl === 'string' && !imageUrl.startsWith('data:') && !imageUrl.startsWith('blob:')) { img.crossOrigin = 'Anonymous'; }
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return reject(new Error('Could not get canvas context'));

      ctx.drawImage(img, 0, 0);

      const { data, width, height } = ctx.getImageData(
        0,
        0,
        canvas.width,
        canvas.height,
      );

      const isPixelEmpty = (index: number) => {
        const threshold = 30; // sum of RGB for "black"
        if (!data) return false;
        return (
          (data[index + 3] ?? 0) < 128 ||
          (data[index] ?? 0) +
            (data[index + 1] ?? 0) +
            (data[index + 2] ?? 0) <
            threshold
        );
      };

      let top = 0,
        bottom = height,
        left = 0,
        right = width;
      // Find top crop
      for (let y = 0; y < height; y++) {
        let rowHasContent = false;
        for (let x = 0; x < width; x++) {
          if (!isPixelEmpty((y * width + x) * 4)) {
            rowHasContent = true;
            break;
          }
        }
        if (rowHasContent) {
          top = y;
          break;
        }
      }
      // Find bottom crop
      for (let y = height - 1; y >= top; y--) {
        let rowHasContent = false;
        for (let x = 0; x < width; x++) {
          if (!isPixelEmpty((y * width + x) * 4)) {
            rowHasContent = true;
            break;
          }
        }
        if (rowHasContent) {
          bottom = y + 1;
          break;
        }
      }
      // Find left crop
      for (let x = 0; x < width; x++) {
        let colHasContent = false;
        for (let y = top; y < bottom; y++) {
          if (!isPixelEmpty((y * width + x) * 4)) {
            colHasContent = true;
            break;
          }
        }
        if (colHasContent) {
          left = x;
          break;
        }
      }
      // Find right crop
      for (let x = width - 1; x >= left; x--) {
        let colHasContent = false;
        for (let y = top; y < bottom; y++) {
          if (!isPixelEmpty((y * width + x) * 4)) {
            colHasContent = true;
            break;
          }
        }
        if (colHasContent) {
          right = x + 1;
          break;
        }
      }

      const cropWidth = right - left;
      const cropHeight = bottom - top;

      if (
        (cropWidth === width && cropHeight === height) ||
        cropWidth <= 0 ||
        cropHeight <= 0
      ) {
        return resolve(imageUrl);
      }

      const cropCanvas = document.createElement('canvas');
      cropCanvas.width = cropWidth;
      cropCanvas.height = cropHeight;
      const cropCtx = cropCanvas.getContext('2d');
      if (!cropCtx)
        return reject(new Error('Could not get crop canvas context'));

      cropCtx.drawImage(
        canvas,
        left,
        top,
        cropWidth,
        cropHeight,
        0,
        0,
        cropWidth,
        cropHeight,
      );
      resolve(cropCanvas.toDataURL('image/png'));
    };
    img.onerror = () => reject(new Error('Failed to load image for cropping'));
    img.src = imageUrl;
  });
};

/**
 * Performs a smart crop that keeps the detected subject coordinates in frame.
 * @param imageUrl The image to crop
 * @param aspectRatio The target ratio string "W:H"
 * @param coords The subject bounding box [ymin, xmin, ymax, xmax] (normalized 0-1)
 */
export const getSubjectAwareCrop = (
  imageUrl: string,
  aspectRatio: string,
  coords: [number, number, number, number]
): Promise<string> => {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (typeof imageUrl === 'string' && !imageUrl.startsWith('data:') && !imageUrl.startsWith('blob:')) { img.crossOrigin = 'Anonymous'; }
    img.onload = () => {
      const [ratioW, ratioH] = aspectRatio.split(':').map(Number);
      if (!ratioW || !ratioH || isNaN(ratioW) || isNaN(ratioH)) {
          return reject(new Error('Invalid ratio format'));
      }

      const targetRatio = ratioW / ratioH;
      const originalRatio = img.width / img.height;

      // Subject center in pixels
      // coords are [ymin, xmin, ymax, xmax]
      const ymin = coords[0];
      const xmin = coords[1];
      const ymax = coords[2];
      const xmax = coords[3];

      const subjectCenterY = ((ymin + ymax) / 2) * img.height;
      const subjectCenterX = ((xmin + xmax) / 2) * img.width;

      let cropWidth, cropHeight;

      if (originalRatio > targetRatio) {
        // Source is wider than target: Fix height, crop width
        cropHeight = img.height;
        cropWidth = cropHeight * targetRatio;
      } else {
        // Source is taller than target: Fix width, crop height
        cropWidth = img.width;
        cropHeight = cropWidth / targetRatio;
      }

      // Calculate top-left crop coordinates (sx, sy)
      // Ideally, we want the subject center to be at the crop center
      let sx = subjectCenterX - (cropWidth / 2);
      let sy = subjectCenterY - (cropHeight / 2);

      // Clamp coordinates so the crop window stays within the image bounds
      // Prevent going off the left/top edges
      sx = Math.max(0, sx);
      sy = Math.max(0, sy);

      // Prevent going off the right/bottom edges
      if (sx + cropWidth > img.width) {
        sx = img.width - cropWidth;
      }
      if (sy + cropHeight > img.height) {
        sy = img.height - cropHeight;
      }

      const canvas = document.createElement('canvas');
      canvas.width = cropWidth;
      canvas.height = cropHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) return reject(new Error('Ctx fail'));

      // Draw the crop
      ctx.drawImage(img, sx, sy, cropWidth, cropHeight, 0, 0, cropWidth, cropHeight);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = reject;
    img.src = imageUrl;
  });
};

export const applyWatermark = (
  imageUrl: string,
  options: WatermarkOptions,
): Promise<string> => {
  return new Promise((resolve, reject) => {
    const mainImg = new Image();
    if (typeof imageUrl === 'string' && !imageUrl.startsWith('data:') && !imageUrl.startsWith('blob:')) { mainImg.crossOrigin = 'Anonymous'; }
    mainImg.onload = () => {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) return reject(new Error('Could not get canvas context'));

      canvas.width = mainImg.width;
      canvas.height = mainImg.height;
      ctx.drawImage(mainImg, 0, 0);

      const processAndResolve = () => {
        ctx.globalAlpha = options.opacity;
        const padding = Math.min(canvas.width, canvas.height) * 0.02;

        if (options.type === 'text') {
          const fontSize = canvas.height * (options.size / 100);
          ctx.font = `${options.isBold ? 'bold ' : ''}${fontSize}px ${options.font}`;
          ctx.fillStyle = options.color;
          ctx.textBaseline = 'middle';
          ctx.measureText(options.text);
          let x = 0,
            y = 0;
          switch (options.position) {
            case 'top-left':
              ctx.textAlign = 'left';
              x = padding;
              y = padding + fontSize / 2;
              break;
            case 'top-right':
              ctx.textAlign = 'right';
              x = canvas.width - padding;
              y = padding + fontSize / 2;
              break;
            case 'center':
              ctx.textAlign = 'center';
              x = canvas.width / 2;
              y = canvas.height / 2;
              break;
            case 'bottom-left':
              ctx.textAlign = 'left';
              x = padding;
              y = canvas.height - padding - fontSize / 2;
              break;
            default:
              ctx.textAlign = 'right';
              x = canvas.width - padding;
              y = canvas.height - padding - fontSize / 2;
              break;
          }
          ctx.fillText(options.text, x, y);
          resolve(canvas.toDataURL('image/png'));
        } else if (options.type === 'image' && options.logoUrl) {
          const logoImg = new Image();
          if (typeof options.logoUrl === 'string' && !options.logoUrl.startsWith('data:') && !options.logoUrl.startsWith('blob:')) { logoImg.crossOrigin = 'Anonymous'; }
          logoImg.onload = () => {
            const logoWidth = canvas.width * (options.logoSize / 100);
            const logoHeight = logoImg.height * (logoWidth / logoImg.width);
            let x = 0,
              y = 0;
            switch (options.position) {
              case 'top-left':
                x = padding;
                y = padding;
                break;
              case 'top-right':
                x = canvas.width - padding - logoWidth;
                y = padding;
                break;
              case 'center':
                x = (canvas.width - logoWidth) / 2;
                y = (canvas.height - logoHeight) / 2;
                break;
              case 'bottom-left':
                x = padding;
                y = canvas.height - padding - logoHeight;
                break;
              default:
                x = canvas.width - padding - logoWidth;
                y = canvas.height - padding - logoHeight;
                break;
            }
            ctx.drawImage(logoImg, x, y, logoWidth, logoHeight);
            resolve(canvas.toDataURL('image/png'));
          };
          logoImg.onerror = () => resolve(imageUrl); // Fallback on logo load error
          logoImg.src = options.logoUrl;
        } else {
          resolve(imageUrl); // No valid watermark type
        }
      };
      // Ensure font is loaded for text watermarks
      if (options.type === 'text' && document.fonts) {
        document.fonts
          .load(`12px ${options.font}`)
          .then(processAndResolve)
          .catch(processAndResolve);
      } else {
        processAndResolve();
      }
    };
    mainImg.onerror = () =>
      reject(new Error('Failed to load image for watermarking'));
    mainImg.src = imageUrl;
  });
};

export const resizeCanvas = (
  imageUrl: string,
  aspectRatio: string,
): Promise<string> => {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (typeof imageUrl === 'string' && !imageUrl.startsWith('data:') && !imageUrl.startsWith('blob:')) { img.crossOrigin = 'Anonymous'; }
    img.onload = () => {
      const [ratioW, ratioH] = aspectRatio.split(':').map(Number);
      if (ratioW === undefined || ratioH === undefined)
        return reject(new Error('Invalid aspect ratio'));
      const targetRatio = ratioW / ratioH;
      const originalRatio = img.width / img.height;

      let targetWidth = img.width,
        targetHeight = img.height;
      if (originalRatio > targetRatio) {
        targetHeight = img.width / targetRatio;
      } else {
        targetWidth = img.height * targetRatio;
      }

      const canvas = document.createElement('canvas');
      canvas.width = targetWidth;
      canvas.height = targetHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) return reject(new Error('Could not get canvas context'));

      ctx.drawImage(
        img,
        (targetWidth - img.width) / 2,
        (targetHeight - img.height) / 2,
      );
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = reject;
    img.src = imageUrl;
  });
};

export const convertToFormat = (
  url: string,
  format: 'png' | 'jpeg' | 'webp',
): Promise<string> => {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (typeof url === 'string' && !url.startsWith('data:') && !url.startsWith('blob:')) {
      img.crossOrigin = 'Anonymous';
    }
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return reject(new Error('Could not get canvas context'));
      // For JPEG, fill background with white as it doesn't support transparency
      if (format === 'jpeg') {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      ctx.drawImage(img, 0, 0);
      resolve(canvas.toDataURL(`image/${format}`));
    };
    img.onerror = () =>
      reject(new Error('Failed to load image for format conversion'));
    img.src = url;
  });
};

export const cropToAspectRatio = (
  imageUrl: string,
  aspectRatio: string,
): Promise<string> => {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (typeof imageUrl === 'string' && !imageUrl.startsWith('data:') && !imageUrl.startsWith('blob:')) { img.crossOrigin = 'Anonymous'; }
    img.onload = () => {
      const [ratioW, ratioH] = aspectRatio.split(':').map(Number);
      if (ratioW === undefined || ratioH === undefined)
        return reject(new Error('Invalid aspect ratio'));
      const targetRatio = ratioW / ratioH;
      const originalRatio = img.width / img.height;

      let sx = 0,
        sy = 0,
        sWidth = img.width,
        sHeight = img.height;

      if (originalRatio > targetRatio) {
        // Original is wider than target, crop width
        sWidth = img.height * targetRatio;
        sx = (img.width - sWidth) / 2;
      } else if (originalRatio < targetRatio) {
        // Original is taller than target, crop height
        sHeight = img.width / targetRatio;
        sy = (img.height - sHeight) / 2;
      }

      const canvas = document.createElement('canvas');
      canvas.width = sWidth;
      canvas.height = sHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx)
        return reject(new Error('Could not get canvas context for cropping'));

      ctx.drawImage(img, sx, sy, sWidth, sHeight, 0, 0, sWidth, sHeight);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () =>
      reject(new Error('Failed to load image for aspect ratio crop'));
    img.src = imageUrl;
  });
};

/**
 * Verifies if an image's aspect ratio matches a target ratio string.
 * @param imageUrl The Data URL of the image to check.
 * @param targetRatioString The target ratio, e.g., "16:9".
 * @returns {Promise<boolean>} True if the aspect ratios match within a tolerance.
 */
export const verifyAspectRatio = (
  imageUrl: string,
  targetRatioString: string,
): Promise<boolean> => {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (typeof imageUrl === 'string' && !imageUrl.startsWith('data:') && !imageUrl.startsWith('blob:')) { img.crossOrigin = 'Anonymous'; }
    img.onload = () => {
      try {
        const [targetW, targetH] = targetRatioString.split(':').map(Number);
        if (!targetW || !targetH) {
          // Invalid ratio string, can't verify, so we approve it to avoid blocking the user.
          return resolve(true);
        }
        const targetRatio = targetW / targetH;
        const actualRatio = img.width / img.height;
        const tolerance = 0.05; // Allow 5% tolerance for minor AI deviations.
        const difference = Math.abs(targetRatio - actualRatio);

        // Returns true if the difference is within the allowed tolerance.
        resolve(difference <= tolerance);
      } catch (e) {
        // If parsing fails for any reason, assume it's correct to avoid blocking the user.
        console.error(
          'Could not parse target aspect ratio for verification:',
          e,
        );
        resolve(true);
      }
    };
    img.onerror = () =>
      reject(new Error('Failed to load image for aspect ratio verification'));
    img.src = imageUrl;
  });
};
