import type { PrismaClient } from '../../api/src/generated/prisma/client';

export type VenueReportRow = { id: number; title: string; ticketsSold: number };

// Task 06. The first 50 events of a venue (by startsAt, then id) and how many tickets each sold.
// It works, but look at how many queries it sends. Make it send at most 2.
export async function venueReport(
  prisma: PrismaClient,
  venueId: number,
): Promise<VenueReportRow[]> {
  const events = await prisma.event.findMany({
    where: { venueId },
    orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
    take: 50,
  });

  const report: VenueReportRow[] = [];
  for (const event of events) {
    const ticketsSold = await prisma.ticket.count({
      where: { eventId: event.id },
    });
    report.push({ id: event.id, title: event.title, ticketsSold });
  }
  return report;
}
