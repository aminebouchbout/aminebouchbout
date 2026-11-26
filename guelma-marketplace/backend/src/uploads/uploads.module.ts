import {
  Controller,
  HttpStatus,
  Module,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { fail } from '../common/errors';
import { MAX_UPLOAD_BYTES, StorageService } from '../storage/storage.service';

@Controller('v1/uploads')
export class UploadsController {
  constructor(private readonly storage: StorageService) {}

  /** Envoie une photo (annonce, boutique, réalisation). Renvoie son URL publique. */
  @Post('images')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } }))
  async image(@UploadedFile() file?: Express.Multer.File) {
    if (!file) fail(HttpStatus.BAD_REQUEST, 'FILE_REQUIRED', 'Fichier manquant (champ "file")');
    return { url: await this.storage.savePublicImage(file.buffer) };
  }
}

@Module({ controllers: [UploadsController] })
export class UploadsModule {}
