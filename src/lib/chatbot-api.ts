// Business context and provider credentials must remain server-side. Until a
// tenant-aware backend assistant exists, use deterministic local guidance only.

interface StockAnalysis {
  totalProducts: number;
  totalStockValue: number;
  totalStockUnits: number;
  lowStockItems: Array<{
    name: string;
    sku: string;
    currentStock: number;
    threshold: number;
    category: string;
  }>;
  outOfStockItems: Array<{
    name: string;
    sku: string;
    category: string;
  }>;
  categoryBreakdown: Record<string, { count: number; totalStock: number; lowStock: number }>;
  stockStatus: string;
  lowStockCount: number;
  outOfStockCount: number;
  lowStockPercentage: number;
}

interface BusinessContext {
  products: any[];
  recentOrders: any[];
  totalProducts: number;
  recentRevenue: number;
  stockAnalysis: StockAnalysis;
}

/**
 * Returns deterministic guidance without sending tenant data or API keys from
 * the browser to an external model provider.
 */
export const getChatResponse = async (
  userMessage: string,
  context: BusinessContext
): Promise<string> => getFallbackResponse(userMessage, context);

/**
 * Fallback response when API is not available
 * Provides basic rule-based responses
 */
const getFallbackResponse = (userMessage: string, context: BusinessContext): string => {
  const lowerMessage = userMessage.toLowerCase();

  // Inventory-related queries with detailed stock analysis
  if (lowerMessage.includes("inventory") || lowerMessage.includes("stock") || lowerMessage.includes("product")) {
    const stock = context.stockAnalysis;
    
    if (stock.totalProducts === 0) {
      return "No products in inventory. Add products to start tracking stock levels.";
    }

    if (stock.outOfStockCount > 0 && stock.lowStockCount > 0) {
      const outOfStockNames = stock.outOfStockItems.slice(0, 2).map(i => i.name).join(", ");
      return `⚠️ Urgent: ${stock.outOfStockCount} items out of stock (${outOfStockNames}) and ${stock.lowStockCount} low stock items. Prioritize restocking to prevent lost sales.`;
    }

    if (stock.outOfStockCount > 0) {
      const outOfStockNames = stock.outOfStockItems.slice(0, 2).map(i => i.name).join(", ");
      return `⚠️ ${stock.outOfStockCount} items are out of stock: ${outOfStockNames}. Restock immediately to avoid sales loss.`;
    }

    if (stock.lowStockCount > 0) {
      const lowStockNames = stock.lowStockItems.slice(0, 3).map(i => `${i.name} (${i.currentStock}/${i.threshold})`).join(", ");
      return `${stock.lowStockCount} items need restocking (${stock.lowStockPercentage}% of inventory): ${lowStockNames}. Order soon to maintain stock levels.`;
    }

    if (lowerMessage.includes("how many") || lowerMessage.includes("count") || lowerMessage.includes("total")) {
      return `You have ${stock.totalProducts} products with ${stock.totalStockUnits} total units in stock. Inventory value: ₹${stock.totalStockValue.toFixed(2)}.`;
    }

    return `Inventory healthy: ${stock.totalProducts} products, ${stock.totalStockUnits} units (₹${stock.totalStockValue.toFixed(2)} value). Monitor slow-movers and adjust reorder points.`;
  }

  // Sales-related queries
  if (lowerMessage.includes("sales") || lowerMessage.includes("revenue") || lowerMessage.includes("revenue trend")) {
    if (context.recentRevenue > 0) {
      return `Recent sales show ₹${context.recentRevenue.toFixed(2)} in revenue. Analyze order patterns to identify peak sales periods and optimize inventory accordingly.`;
    }
    return `Focus on increasing average order value through cross-selling and upselling strategies. Consider bundling popular products together.`;
  }

  // Promotions with stock awareness
  if (lowerMessage.includes("promotion") || lowerMessage.includes("discount") || lowerMessage.includes("offer")) {
    const slowMoving = context.products.filter(p => p.stock_quantity > p.low_stock_threshold * 2);
    
    if (slowMoving.length > 0) {
      const topSlow = slowMoving
        .sort((a, b) => (b.stock_quantity || 0) - (a.stock_quantity || 0))
        .slice(0, 3)
        .map(p => p.name)
        .join(", ");
      return `Review slow-moving items: ${topSlow}. Check item age, margin, and demand before choosing a promotion.`;
    }
    return `No overstocked items were identified. Review margins and sales history before setting a discount.`;
  }

  // Trends
  if (lowerMessage.includes("trend") || lowerMessage.includes("forecast") || lowerMessage.includes("predict")) {
    return `A forecast is not available in this assistant. Review historical sales, supplier lead times, and seasonality before adjusting reorder quantities.`;
  }

  // Category-specific queries
  if (lowerMessage.includes("category") || lowerMessage.includes("categories")) {
    const stock = context.stockAnalysis;
    const categories = Object.entries(stock.categoryBreakdown);
    if (categories.length > 0) {
      const categorySummary = categories
        .map(([cat, data]) => `${cat}: ${data.count} products, ${data.lowStock} need restock`)
        .slice(0, 3)
        .join("; ");
      return `Category breakdown: ${categorySummary}. Focus restocking on categories with high low-stock ratios.`;
    }
  }

  // Stock value queries
  if (lowerMessage.includes("value") || lowerMessage.includes("worth") || lowerMessage.includes("investment")) {
    const stock = context.stockAnalysis;
    const avgVal = stock.totalProducts > 0 ? stock.totalStockValue / stock.totalProducts : 0;
    return `Total inventory value: ₹${stock.totalStockValue.toFixed(2)} across ${stock.totalProducts} products. Average value per product: ₹${avgVal.toFixed(2)}.`;
  }

  // Seasonal questions must not imply a forecast unsupported by historical data.
  if (lowerMessage.includes("diwali") || lowerMessage.includes("festival") || lowerMessage.includes("seasonal") || lowerMessage.includes("holiday")) {
    const stock = context.stockAnalysis;
    const lowStockNames = stock.lowStockItems.slice(0, 5).map(i => i.name).join(", ");
    
    if (stock.lowStockCount > 0) {
      return `${stock.lowStockCount} items are already below threshold: ${lowStockNames}. Review their prior seasonal sales and supplier lead times before placing a larger order.`;
    }
    if (stock.totalStockUnits > 0) return `Current inventory has ${stock.totalStockUnits} units and no reported low-stock items. This assistant has no seasonal demand forecast; check prior holiday sales before changing orders.`;
    return `There is no inventory history available for a seasonal estimate. Review prior holiday sales before placing additional stock orders.`;
  }

  // Specific restock questions
  if ((lowerMessage.includes("should") && lowerMessage.includes("restock")) || 
      (lowerMessage.includes("restock") && (lowerMessage.includes("now") || lowerMessage.includes("when")))) {
    const stock = context.stockAnalysis;
    
    if (stock.outOfStockCount > 0) {
      const outOfStockNames = stock.outOfStockItems.slice(0, 3).map(i => i.name).join(", ");
      return `YES, urgent restock needed! ${stock.outOfStockCount} items are sold out: ${outOfStockNames}. Restock immediately to prevent sales loss.`;
    }
    
    if (stock.lowStockCount > 0) {
      const lowStockNames = stock.lowStockItems.slice(0, 4).map(i => `${i.name} (${i.currentStock} left)`).join(", ");
      return `Yes, restock ${stock.lowStockCount} items now: ${lowStockNames}. Current stock is below threshold - order soon to maintain availability.`;
    }
    
    return `No urgent restock needed. Your inventory is healthy. Monitor sales velocity and reorder when items reach 50% of threshold.`;
  }

  // General advice with stock context
  if (lowerMessage.includes("how") || lowerMessage.includes("what") || lowerMessage.includes("advice") || lowerMessage.includes("recommend")) {
    const stock = context.stockAnalysis;
    if (stock.stockStatus === "critical") {
      return `URGENT: ${stock.lowStockCount} items need restocking. Prioritize reorders for ${stock.lowStockItems.slice(0, 2).map(i => i.name).join(" and ")} to prevent stockouts.`;
    }
    if (stock.stockStatus === "warning") {
      return `Warning: ${stock.lowStockCount} items (${stock.lowStockPercentage}%) are low stock. Review and restock ${stock.lowStockItems.slice(0, 3).map(i => i.name).join(", ")} soon.`;
    }
    return `Optimize inventory with ABC analysis: prioritize high-value fast-movers, maintain safety stock, use data-driven reorder points based on sales velocity.`;
  }

  // Default response - more helpful
  const stock = context.stockAnalysis;
  if (stock.totalProducts > 0) {
    const summary = stock.lowStockCount > 0 
      ? `${stock.lowStockCount} items need restocking`
      : stock.outOfStockCount > 0
      ? `${stock.outOfStockCount} items are out of stock`
      : `Inventory is healthy`;
    return `I have access to your ${stock.totalProducts} products and stock data. ${summary}. Ask me specific questions like "which items need restocking?", "what's my inventory worth?", or "should I restock for Diwali?"`;
  }
  return `I can help with inventory management, sales optimization, trend analysis, and promotional strategies. Add products to get specific insights about your stock!`;
};

