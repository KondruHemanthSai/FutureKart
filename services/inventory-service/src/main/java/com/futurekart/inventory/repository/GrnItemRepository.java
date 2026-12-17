package com.futurekart.inventory.repository;

import com.futurekart.inventory.entity.GrnItem;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface GrnItemRepository extends JpaRepository<GrnItem, String> {
    List<GrnItem> findByGrnIdIn(List<String> grnIds);
}
