import React from "react";
import {
  ArrowLeftRight,
  Banknote,
  Briefcase,
  Car,
  Coffee,
  CreditCard,
  Gift,
  HeartHandshake,
  Home,
  Landmark,
  PiggyBank,
  Shield,
  ShoppingBag,
  Sparkles,
  Tag,
  TrendingUp,
  Utensils,
  Wallet,
} from "lucide-react";

interface CategoryIconProps {
  name: string;
  className?: string;
}

/**
 * Ánh xạ tên icon lưu trong dữ liệu sang biểu tượng vector sắc nét của `lucide-react`.
 */
export const CategoryIcon: React.FC<CategoryIconProps> = ({
  name,
  className = "w-4 h-4",
}) => {
  switch (name) {
    case "utensils":
      return <Utensils className={className} />;
    case "coffee":
      return <Coffee className={className} />;
    case "car":
      return <Car className={className} />;
    case "shopping-bag":
      return <ShoppingBag className={className} />;
    case "home":
      return <Home className={className} />;
    case "briefcase":
      return <Briefcase className={className} />;
    case "sparkles":
      return <Sparkles className={className} />;
    case "heart-handshake":
      return <HeartHandshake className={className} />;
    case "shield":
      return <Shield className={className} />;
    case "wallet":
      return <Wallet className={className} />;
    case "trending-up":
      return <TrendingUp className={className} />;
    case "gift":
      return <Gift className={className} />;
    case "landmark":
      return <Landmark className={className} />;
    case "banknote":
      return <Banknote className={className} />;
    case "credit-card":
      return <CreditCard className={className} />;
    case "piggy-bank":
      return <PiggyBank className={className} />;
    case "transfer":
      return <ArrowLeftRight className={className} />;
    default:
      return <Tag className={className} />;
  }
};
