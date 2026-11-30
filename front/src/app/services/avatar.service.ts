import { Injectable } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class AvatarService {
  private readonly maxFileSize = 5 * 1024 * 1024;
  private readonly maxDataUrlLength = 80_000;

  async fromFile(file: File): Promise<string> {
    if (!file.type.startsWith('image/')) {
      throw new Error('Selecione um arquivo de imagem.');
    }
    if (file.size > this.maxFileSize) {
      throw new Error('A imagem deve ter no máximo 5 MB.');
    }

    const source = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => typeof reader.result === 'string'
        ? resolve(reader.result)
        : reject(new Error('Não foi possível ler a imagem.'));
      reader.onerror = () => reject(new Error('Não foi possível ler a imagem.'));
      reader.readAsDataURL(file);
    });

    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const loadedImage = new Image();
      loadedImage.onload = () => resolve(loadedImage);
      loadedImage.onerror = () => reject(new Error('O arquivo selecionado não é uma imagem válida.'));
      loadedImage.src = source;
    });

    const scale = Math.min(1, 256 / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Não foi possível processar a imagem.');
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    const avatar = canvas.toDataURL('image/jpeg', 0.8);
    if (avatar.length > this.maxDataUrlLength) {
      throw new Error('Não foi possível reduzir a imagem. Escolha outra foto.');
    }
    return avatar;
  }
}
