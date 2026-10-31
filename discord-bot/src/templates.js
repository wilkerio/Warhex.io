const {
  ContainerBuilder,
  TextDisplayBuilder,
  SeparatorBuilder,
  SeparatorSpacingSize,
  MediaGalleryBuilder,
  MediaGalleryItemBuilder,
  SectionBuilder,
  ThumbnailBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  AttachmentBuilder,
  MessageFlags
} = require("discord.js");

// Message templates built with Discord Components V2: one accent-coloured card made of
// text blocks, separators, images and link buttons. A V2 message cannot also carry
// `content` or `embeds`, and all text in it counts toward a 4000 character limit.

const BRAND = { purple: 0x8f6bff, cyan: 0x60eaff, gold: 0xffc857, red: 0xff5c6c, blue: 0x4d8dff, green: 0x57f287 };
const TEXT_LIMIT = 4000;

/**
 * parts: ordered list of
 *   { text }                      markdown block
 *   { sep: true|"small" }         divider line
 *   { image: "file.png" }         full-width image (must be listed in files)
 *   { gallery: ["a.png","b.png"] } several images
 *   { section: text, thumb: "file.png" }   text with a small image on the right
 *   { buttons: [{label, emoji, url}] }     up to 5 link buttons
 * files: [{ path, name }] attachments referenced above as attachment://name
 */
function buildCard({ accent = BRAND.purple, parts, files = [] }) {
  const card = new ContainerBuilder().setAccentColor(accent);
  let textLength = 0;
  const count = (s) => {
    textLength += String(s).length;
  };

  for (const part of parts) {
    if (part.text) {
      count(part.text);
      card.addTextDisplayComponents(new TextDisplayBuilder().setContent(part.text));
    } else if (part.sep) {
      card.addSeparatorComponents(
        new SeparatorBuilder()
          .setDivider(true)
          .setSpacing(part.sep === "small" ? SeparatorSpacingSize.Small : SeparatorSpacingSize.Large)
      );
    } else if (part.image) {
      card.addMediaGalleryComponents(
        new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(`attachment://${part.image}`))
      );
    } else if (part.gallery) {
      card.addMediaGalleryComponents(
        new MediaGalleryBuilder().addItems(...part.gallery.map((n) => new MediaGalleryItemBuilder().setURL(`attachment://${n}`)))
      );
    } else if (part.section) {
      count(part.section);
      card.addSectionComponents(
        new SectionBuilder()
          .addTextDisplayComponents(new TextDisplayBuilder().setContent(part.section))
          .setThumbnailAccessory(new ThumbnailBuilder().setURL(/^https?:/.test(part.thumb) ? part.thumb : `attachment://${part.thumb}`))
      );
    } else if (part.buttons) {
      card.addActionRowComponents(
        new ActionRowBuilder().addComponents(
          ...part.buttons.slice(0, 5).map((b) => {
            const btn = new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel(b.label).setURL(b.url);
            if (b.emoji) btn.setEmoji(b.emoji);
            return btn;
          })
        )
      );
    }
  }
  if (textLength > TEXT_LIMIT) throw new Error(`card text too long: ${textLength}/${TEXT_LIMIT}`);

  return {
    components: [card],
    flags: MessageFlags.IsComponentsV2,
    files: files.map((f) => new AttachmentBuilder(f.path, { name: f.name })),
    allowedMentions: { parse: [] }
  };
}

module.exports = { buildCard, BRAND, TEXT_LIMIT };
