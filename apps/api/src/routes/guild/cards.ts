import { CARD_IMAGE_MAX_BYTES, CARD_KINDS, CARD_SIZE, assertFeature, jpegSize, t } from '@nexora/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { audit } from '../../lib/audit.js';
import { badRequest, notFound, parse } from '../../lib/errors.js';
import { getEntitlements } from '../../lib/guild-cache.js';

const PREFIX = 'data:image/jpeg;base64,';

/** Eigene Hintergründe der Rang- und Willkommenskarten (Premium). Das Dashboard schneidet das Bild vorher zu. */
export async function guildCardRoutes(app: FastifyInstance) {
  const { prisma } = app.deps;
  const target = (req: FastifyRequest) => {
    const { guildId, kind } = req.params as { guildId: string; kind: string };
    return { guildId, kind: parse(z.enum(CARD_KINDS), kind) };
  };

  app.get('/cards/:kind/image', async (req, reply) => {
    const row = await prisma.cardImage.findUnique({ where: { guildId_kind: target(req) } });
    if (!row) throw notFound(t('Bild'));
    return reply
      .header('Content-Type', 'image/jpeg')
      .header('X-Content-Type-Options', 'nosniff')
      .header('Cache-Control', 'private, no-store')
      .send(Buffer.from(row.data));
  });

  app.put('/cards/:kind/image', async (req, reply) => {
    const { guildId, kind } = target(req);
    assertFeature(await getEntitlements(app, guildId), 'cards.image');
    const { image } = parse(z.object({ image: z.string().max(CARD_IMAGE_MAX_BYTES * 1.4) }), req.body);
    const data = image.startsWith(PREFIX) ? Buffer.from(image.slice(PREFIX.length), 'base64') : null;
    const size = data && jpegSize(data);
    if (!size) throw badRequest(t('Ungültiges Bildformat'));
    if (data.length > CARD_IMAGE_MAX_BYTES) throw badRequest(t('Bild zu groß (max. 1 MB)'));
    // Exakt die Kartengröße: Ein kleines Datenpaket mit riesigen Maßen würde den Bot lahmlegen
    const { width, height } = CARD_SIZE[kind];
    if (size.width !== width || size.height !== height)
      throw badRequest(t('Das Bild muss {width} × {height} Pixel groß sein', { width, height }));
    const bytes = new Uint8Array(data);
    await prisma.cardImage.upsert({
      where: { guildId_kind: { guildId, kind } },
      create: { guildId, kind, data: bytes },
      update: { data: bytes },
    });
    await audit(app, { guildId, actorId: req.session!.userId, action: 'cards.image', target: kind });
    return reply.code(204).send();
  });

  app.delete('/cards/:kind/image', async (req, reply) => {
    const { guildId, kind } = target(req);
    await prisma.cardImage.deleteMany({ where: { guildId, kind } });
    await audit(app, { guildId, actorId: req.session!.userId, action: 'cards.imageDelete', target: kind });
    return reply.code(204).send();
  });
}
