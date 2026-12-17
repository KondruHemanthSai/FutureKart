package com.futurekart.inventory.repository;

import com.futurekart.inventory.entity.GoodsReceivedNote;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface GoodsReceivedNoteRepository extends JpaRepository<GoodsReceivedNote, String> {
    List<GoodsReceivedNote> findByUserIdOrderByCreatedAtDesc(String userId);
    List<GoodsReceivedNote> findByPoId(String poId);
}
