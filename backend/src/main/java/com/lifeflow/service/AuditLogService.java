package com.lifeflow.service;

import com.lifeflow.dto.DashboardDtos;
import com.lifeflow.dto.PageResponse;
import com.lifeflow.entity.AuditLog;
import com.lifeflow.entity.User;
import com.lifeflow.mapper.LifeFlowMapper;
import com.lifeflow.repository.AuditLogRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuditLogService {

    private final AuditLogRepository auditLogRepository;
    private final LifeFlowMapper mapper;

    public AuditLogService(AuditLogRepository auditLogRepository, LifeFlowMapper mapper) {
        this.auditLogRepository = auditLogRepository;
        this.mapper = mapper;
    }

    @Transactional
    public void log(User actor, String action, String entityType, String entityId, String details) {
        AuditLog entry = new AuditLog();
        entry.setActor(actor);
        entry.setActorEmail(actor != null ? actor.getEmail() : "system@lifeflow.org");
        entry.setAction(action);
        entry.setEntityType(entityType);
        entry.setEntityId(entityId);
        entry.setDetails(details);
        auditLogRepository.save(entry);
    }

    @Transactional(readOnly = true)
    public PageResponse<DashboardDtos.AuditLogDto> getAuditLogs(Pageable pageable) {
        Page<DashboardDtos.AuditLogDto> page = auditLogRepository.findAllByOrderByCreatedAtDesc(pageable)
                .map(mapper::toAuditLogDto);
        return mapper.toPageResponse(page);
    }
}
