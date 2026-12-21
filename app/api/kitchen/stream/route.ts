import { NextRequest, NextResponse } from "next/server";
import { auth } from "../../../../auth";
import { Role } from "@prisma/client";
import { orderBus, type OrderEvent } from "../../../../lib/order-events";
import { staffBranchId } from "../../../../lib/staff-branch";

export async function GET(req: NextRequest) {
  const session = await auth();
  const allowedRoles: Role[] = [Role.KITCHEN_STAFF, Role.DELIVERY_AGENT, Role.ADMIN, Role.SYSTEM_ADMIN];

  if (!session?.user || !allowedRoles.includes(session.user.role)) {
    return NextResponse.json(
      { error: "Unauthorized role for kitchen stream" },
      { status: 403 }
    );
  }

  // Staff tied to a branch only hear about that branch's orders.
  const branchId = await staffBranchId(session.user.id);

  const stream = new ReadableStream({
    start(controller) {
      const encoder = new TextEncoder();
      controller.enqueue(
        encoder.encode(`data: ${JSON.stringify({ status: "connected" })}\n\n`)
      );

      // Heartbeat pulse every 25 seconds to keep connection alive
      const interval = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(`: heartbeat\n\n`));
        } catch {
          clearInterval(interval);
        }
      }, 25000);

      const onOrder = (event: OrderEvent) => {
        if (branchId && event.branchId !== branchId) return;
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}

`));
        } catch {
          orderBus.off("order", onOrder);
        }
      };
      orderBus.on("order", onOrder);

      req.signal.addEventListener("abort", () => {
        clearInterval(interval);
        orderBus.off("order", onOrder);
      });
    },
  });

  return new NextResponse(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
